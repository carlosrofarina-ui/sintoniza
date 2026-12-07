"""Serviço do painel do Sintoniza Play: coletor de audiência + painel admin (Python stdlib).

  python3 -m painel.servico                 # sobe coletor (127.0.0.1:8791) e painel (127.0.0.1:8792)
  python3 -m painel.servico --gerar-senha   # cria /root/.sintoniza-admin-senha e o hash do admin

Variáveis (padrões de produção):
  SINTONIZA_AUDIENCIA_DB=/var/lib/sintoniza/audiencia.db
  SINTONIZA_GRADES=/var/www/sintoniza/data/grade.json:/var/www/sintoniza/data/grade-es.json:/var/www/sintoniza/data/grade-en.json
                                                         canais válidos e nomes (todas as grades, ':')
  SINTONIZA_GRADE=...                                    (antiga, uma grade só; vale se GRADES não existir)
  SINTONIZA_ADMIN=/var/lib/sintoniza/painel-admin.json   usuário + hash scrypt (600)
  SINTONIZA_ADMIN_SENHA=/root/.sintoniza-admin-senha     senha em texto, só para o dono (600)
  SINTONIZA_ANUNCIOS=/var/lib/sintoniza/anuncios.json    config de anúncios (painel → GET /api/anuncios)
  SINTONIZA_ANUNCIOS_LOG=/var/lib/sintoniza/anuncios-log.jsonl  quem mudou o quê
  COLETOR_ENDERECO=127.0.0.1:8791   PAINEL_ENDERECO=127.0.0.1:8792

Para estender o painel (ex.: anúncios, item 34) use `registrar_pagina` (ver docs/painel.md).
"""
import json
import mimetypes
import os
import re
import sys
import threading
import time
from dataclasses import dataclass
from html import escape
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from .auth import Credenciais, Sessoes, TentativasLogin, gerar_credenciais
from .coletor import Banco, EventoInvalido, LimiteTaxa, MAX_CORPO, validar
from .graficos import barras, colunas
from .anuncios import Armazem, PADRAO as PADRAO_ANUNCIOS, carregar_snippets, publico

AQUI = os.path.dirname(os.path.abspath(__file__))
FONTES = os.path.join(AQUI, "..", "..", "fonts")
COOKIE_SESSAO, COOKIE_PRE = "__Host-sp_sessao", "__Host-sp_pre"
CSP = ("default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' data:; form-action 'self'; "
       "frame-ancestors 'none'; base-uri 'none'")
ERROS_YT = {2: "parâmetro inválido (id do vídeo)", 5: "erro do player HTML5", 100: "vídeo removido ou privado",
            101: "dono não permite incorporar", 150: "dono não permite incorporar",
            153: "player sem referência de origem", 900: "travou sem tocar (15 s)"}


# ---------------- canais (da grade publicada) ----------------
def caminhos_grades(env):
    """Grades cujos canais o coletor aceita (item 37: PT + ES). SINTONIZA_GRADES > SINTONIZA_GRADE > padrão."""
    return env.get("SINTONIZA_GRADES") or env.get("SINTONIZA_GRADE") or \
        "/var/www/sintoniza/data/grade.json:/var/www/sintoniza/data/grade-es.json:/var/www/sintoniza/data/grade-en.json"


class Canais:
    """`caminho`: uma grade ou várias separadas por ':' (ids das grades não colidem: ES/EN usam sufixo -es/-en)."""
    def __init__(self, caminho, validade=300):
        self.caminho, self.validade = caminho, validade
        self.caminhos = [c for c in str(caminho).split(":") if c]
        self._lido, self._mapa, self._videos = 0, {}, {}
        self._trava = threading.Lock()

    def mapa(self):
        with self._trava:
            if time.time() - self._lido > self.validade:
                novo, videos, algum = {}, {}, False
                for caminho in self.caminhos:
                    try:
                        with open(caminho, encoding="utf-8") as f:
                            g = json.load(f)
                        novo.update({c["id"]: (c.get("numero", 0), c.get("nome", c["id"])) for c in g.get("canais", [])})
                        for c in g.get("canais", []):  # vídeos por canal (validação estrita do campo `video`)
                            v = {e.get("videoId") for e in c.get("episodios", [])}
                            if isinstance(c.get("live"), dict) and c["live"].get("videoId"):
                                v.add(c["live"]["videoId"])
                            videos.setdefault(c["id"], set()).update(v)
                        algum = True
                    except (OSError, ValueError, KeyError):
                        novo.update({k: v for k, v in self._mapa.items() if k not in novo})  # mantém o último mapa bom
                        videos.update({k: v for k, v in self._videos.items() if k not in videos})
                if algum:
                    self._mapa, self._videos = novo, videos
                self._lido = time.time()
            return self._mapa

    def videos(self):
        """{canal: set(videoIds)} da grade publicada (validação estrita do campo `video`)."""
        self.mapa()
        return self._videos

    def ids(self):
        return set(self.mapa())

    def nome(self, cid):
        n = self.mapa().get(cid)
        return f"{n[0]} {n[1]}" if n else (cid or "(sem canal)")


# ---------------- páginas extensíveis ----------------
@dataclass
class Pagina:
    slug: str
    titulo: str
    get: callable          # (ctx, consulta) -> html  |  com estado=True: (ctx, consulta, estado) -> html
    post: callable = None  # (ctx, form) | com estado=True: (ctx, form, usuario) -> [erros]; CSRF já conferido
    estado: bool = False   # recebe {"csrf", "usuario", "erros", "form"} e devolve erros no POST


PAGINAS = []


def registrar_pagina(slug, titulo, get, post=None, estado=False):
    PAGINAS[:] = [p for p in PAGINAS if p.slug != slug] + [Pagina(slug, titulo, get, post, estado)]


def _ler(p):
    with open(p, "rb") as f:
        return f.read()


def _fmt(n):
    return f"{n:,.0f}".replace(",", ".")


def _vazio(texto):
    return f'<p class="vazio">{escape(texto)}</p>'


def pag_agora(ctx, q):
    linhas = ctx.banco.audiencia_agora()
    total = sum(v for _, v in linhas)
    hoje_s = ctx.banco.contagem("sintonia", dias=1)
    hoje_m = ctx.banco.contagem("tempo_assistido", dias=1)
    h = [f'<div class="resumo"><p><strong class="num">{str(round(total, 1)).replace(".", ",")}</strong> pessoas assistindo, '
         f'em média, nesta hora</p><p><strong class="num">{_fmt(hoje_s)}</strong> sintonias hoje</p>'
         f'<p><strong class="num">{_fmt(hoje_m)}</strong> minutos assistidos hoje</p></div>']
    if not linhas:
        return "".join(h) + _vazio("Ninguém assistiu nesta hora ainda. Os números aparecem assim que alguém sintonizar.")
    maior = max(v for _, v in linhas) or 1
    h.append('<ol class="dial">')
    for cid, v in linhas[:20]:
        num, nome = ctx.canais.mapa().get(cid, ("?", cid))
        nivel = max(1, round(5 * v / maior))
        h.append(f'<li><span class="dial-num">{escape(str(num))}</span><span class="dial-nome">{escape(nome)}</span>'
                 f'<span class="sinal" role="img" aria-label="nível {nivel} de 5">'
                 + "".join(f'<i class="{"on" if i < nivel else ""}"></i>' for i in range(5)) +
                 f'</span><span class="dial-valor">{str(v).replace(".", ",")}</span></li>')
    h.append("</ol>")
    return "".join(h)


def pag_canais(ctx, q):
    canal = q.get("canal", [""])[0]
    dias = 90 if q.get("dias", [""])[0] == "90" else 30
    if canal and canal not in ctx.canais.ids():
        canal = ""
    opcoes = "".join(f'<option value="{escape(c)}"{" selected" if c == canal else ""}>{escape(ctx.canais.nome(c))}</option>'
                     for c in sorted(ctx.canais.ids(), key=lambda c: ctx.canais.mapa()[c][0]))
    serie = ctx.banco.por_dia(dias=dias, canal=canal or None)
    titulo = ctx.canais.nome(canal) if canal else "Todos os canais"
    form = (f'<form class="filtro" method="get"><label>Canal <select name="canal"><option value="">Todos os canais</option>{opcoes}'
            f'</select></label><label>Período <select name="dias"><option value="30">30 dias</option>'
            f'<option value="90"{" selected" if dias == 90 else ""}>90 dias</option></select></label>'
            f'<button type="submit">Mostrar</button></form>')
    corpo = (colunas(serie, f"Minutos assistidos por dia, {titulo}, últimos {dias} dias")
             if any(v for _, v in serie) else _vazio("Sem minutos assistidos neste período."))
    return form + f"<h2>{escape(titulo)}: minutos assistidos por dia</h2>" + corpo


def pag_plataformas(ctx, q):
    nomes = {"site": "Site", "app": "App no celular", "tv": "Android TV"}
    itens = [(nomes.get(p, p), v) for p, v in ctx.banco.por_plataforma(dias=30)]
    aberturas = ctx.banco.contagem("app_aberto", dias=30)
    offline = ctx.banco.contagem("offline", dias=30)
    return ("<h2>Minutos assistidos nos últimos 30 dias</h2>"
            + (barras(itens, "Minutos assistidos por plataforma, 30 dias") or _vazio("Sem dados nos últimos 30 dias."))
            + f'<div class="resumo"><p><strong class="num">{_fmt(aberturas)}</strong> aberturas do app</p>'
            f'<p><strong class="num">{_fmt(offline)}</strong> vezes que alguém ficou sem conexão</p></div>')


def pag_top(ctx, q):
    top = ctx.banco.top_canais(dias=7)
    if not top:
        return _vazio("Sem audiência nos últimos 7 dias.")
    linhas = "".join(f"<tr><td>{escape(ctx.canais.nome(c))}</td><td class=\"n\">{_fmt(m)}</td><td class=\"n\">{_fmt(s)}</td></tr>"
                     for c, m, s in top)
    return ("<h2>Últimos 7 dias</h2>" + barras([(ctx.canais.nome(c), m) for c, m, _ in top], "Minutos assistidos por canal, 7 dias")
            + f'<table><caption>Top canais, 7 dias</caption><thead><tr><th scope="col">Canal</th>'
            f'<th scope="col" class="n">Minutos</th><th scope="col" class="n">Sintonias</th></tr></thead><tbody>{linhas}</tbody></table>')


def pag_erros(ctx, q):
    erros = ctx.banco.erros(dias=7)
    if not erros:
        return _vazio("Nenhum erro do player nos últimos 7 dias.")
    por_canal = {}
    for c, _, n in erros:
        por_canal[c] = por_canal.get(c, 0) + n
    linhas = "".join(f"<tr><td>{escape(ctx.canais.nome(c))}</td><td class=\"n\">{cod}</td><td>{escape(ERROS_YT.get(cod, ''))}</td>"
                     f"<td class=\"n\">{_fmt(n)}</td></tr>" for c, cod, n in erros)
    return ("<h2>Erros do player nos últimos 7 dias</h2>"
            "<p class=\"nota\">Muitos erros 100, 101 ou 150 num canal indicam vídeos para tirar da grade na moderação.</p>"
            + barras(sorted(((ctx.canais.nome(c), n) for c, n in por_canal.items()), key=lambda x: -x[1]),
                     "Erros por canal, 7 dias", classe="alerta")
            + f'<table><caption>Erros por canal e código</caption><thead><tr><th scope="col">Canal</th><th scope="col" class="n">Código</th>'
            f'<th scope="col">Significado</th><th scope="col" class="n">Vezes</th></tr></thead><tbody>{linhas}</tbody></table>')


registrar_pagina("agora", "Agora", pag_agora)
registrar_pagina("canais", "Por canal e dia", pag_canais)
registrar_pagina("plataformas", "Plataformas", pag_plataformas)
registrar_pagina("top", "Top canais", pag_top)
registrar_pagina("erros", "Erros", pag_erros)
from . import pagina_anuncios as _pa  # noqa: E402  (depois das páginas de audiência no menu)
registrar_pagina("anuncios", "Anúncios", _pa.get, _pa.post, estado=True)


def layout(titulo, conteudo, ativo=None, csrf="", usuario=None):
    nav = ""
    if usuario:
        itens = "".join(f'<li><a href="/{p.slug}"{" aria-current=\"page\"" if p.slug == ativo else ""}>{escape(p.titulo)}</a></li>'
                        for p in PAGINAS)
        nav = (f'<nav class="lateral" aria-label="Seções do painel"><ul>{itens}</ul>'
               f'<form method="post" action="/sair"><input type="hidden" name="csrf" value="{escape(csrf)}">'
               f'<button type="submit" class="leve">Sair</button></form></nav>')
    return (f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">'
            f'<title>{escape(titulo)} · Painel Sintoniza</title><link rel="stylesheet" href="/static/painel.css"></head>'
            f'<body><a class="pular" href="#conteudo">Pular para o conteúdo</a><header class="topo"><p class="marca">'
            f'Sintoniza <span>painel</span></p></header><div class="casco{"" if usuario else " sem-menu"}">{nav}<main id="conteudo">'
            f'<h1>{escape(titulo)}</h1>{conteudo}</main></div></body></html>')


# ---------------- HTTP ----------------
class Contexto:
    def __init__(self, banco, canais, credenciais, sessoes=None, limite=None, tentativas=None, anuncios=None):
        self.banco, self.canais, self.credenciais = banco, canais, credenciais
        self.anuncios = anuncios  # painel.anuncios.Armazem (None: tudo desligado)
        self.sessoes = sessoes or Sessoes()
        self.limite = limite or LimiteTaxa(60)
        self.tentativas = tentativas or TentativasLogin()


def _cliente(h):
    xff = h.headers.get("X-Forwarded-For", "")
    return xff.split(",")[0].strip() or h.client_address[0]


class Base(BaseHTTPRequestHandler):
    ctx: Contexto = None
    server_version = "sintoniza"
    sys_version = ""

    def log_message(self, *a):  # sem log de acesso: não registra IP nem UA
        pass

    def _enviar(self, codigo, corpo=b"", tipo="text/plain; charset=utf-8", extra=()):
        self.send_response(codigo)
        for k, v in extra:
            self.send_header(k, v)
        if corpo:
            self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        if corpo and self.command != "HEAD":
            self.wfile.write(corpo)

    def _corpo(self, limite):
        n = int(self.headers.get("Content-Length") or 0)
        if n > limite:
            return None
        return self.rfile.read(n)


class Coletor(Base):
    def do_POST(self):
        if urlsplit(self.path).path != "/api/evento":
            return self._enviar(404)
        if not self.ctx.limite.permitir(_cliente(self)):
            return self._enviar(429)
        corpo = self._corpo(MAX_CORPO)
        if corpo is None:
            return self._enviar(413)
        try:
            ev = validar(corpo, self.ctx.canais.ids(), self.ctx.canais.videos())
        except EventoInvalido:
            return self._enviar(400)
        self.ctx.banco.registrar(ev)
        self._enviar(204, extra=[("Cache-Control", "no-store")])

    def do_GET(self):
        caminho = urlsplit(self.path).path
        if caminho == "/api/anuncios":  # config pública de anúncios (IDs públicos); cache curto
            pub = self.ctx.anuncios.publico() if self.ctx.anuncios else publico(PADRAO_ANUNCIOS, [])
            return self._enviar(200, json.dumps(pub, ensure_ascii=False).encode(), "application/json; charset=utf-8",
                                [("Cache-Control", "public, max-age=60"), ("Access-Control-Allow-Origin", "*"),
                                 ("X-Content-Type-Options", "nosniff")])
        if caminho == "/api/status-publico":
            # agregado público para saude.html: só erros por canal nas últimas 24 h (nada por pessoa ou vídeo)
            corpo = json.dumps({"geradoEm": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "janelaHoras": 24,
                                "erros24h": self.ctx.banco.erros_24h()}, separators=(",", ":")).encode()
            return self._enviar(200, corpo, "application/json; charset=utf-8",
                                extra=[("Cache-Control", "public, max-age=300")])
        self._enviar(204 if caminho == "/api/saude" else 404)


class Painel(Base):
    def _seg(self, tipo="text/html; charset=utf-8"):
        return [("Content-Security-Policy", CSP), ("X-Frame-Options", "DENY"), ("Referrer-Policy", "no-referrer"),
                ("X-Content-Type-Options", "nosniff"), ("Cache-Control", "no-store")]

    def _cookies(self):
        c = cookies.SimpleCookie()
        try:
            c.load(self.headers.get("Cookie", ""))
        except cookies.CookieError:
            pass
        return {k: v.value for k, v in c.items()}

    def _html(self, codigo, html, extra=()):
        self._enviar(codigo, html.encode(), "text/html; charset=utf-8", self._seg() + list(extra))

    def _ir(self, para, extra=()):
        self._enviar(303, extra=self._seg() + [("Location", para)] + list(extra))

    @staticmethod
    def _cookie(nome, valor, idade=None):
        s = f"{nome}={valor}; Path=/; HttpOnly; Secure; SameSite=Strict"
        return ("Set-Cookie", s + (f"; Max-Age={idade}" if idade is not None else ""))

    def _sessao(self):
        tok = self._cookies().get(COOKIE_SESSAO)
        return tok, self.ctx.sessoes.usuario(tok)

    def _form(self):
        corpo = self._corpo(4096)
        if corpo is None:
            return None
        return {k: v[0] for k, v in parse_qs(corpo.decode("utf-8", "replace")).items()}

    def _login(self, erro="", codigo=200):
        import secrets
        pre = secrets.token_urlsafe(24)
        msg = f'<p class="erro" role="alert">{escape(erro)}</p>' if erro else ""
        html = layout("Entrar", f'{msg}<form class="login" method="post" action="/login">'
                      f'<input type="hidden" name="csrf" value="{pre}">'
                      f'<label>Usuário <input name="usuario" autocomplete="username" required></label>'
                      f'<label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>'
                      f'<button type="submit">Entrar</button></form>')
        self._html(codigo, html, [self._cookie(COOKIE_PRE, pre, 900)])

    def do_GET(self):
        url = urlsplit(self.path)
        caminho = url.path
        if caminho == "/static/painel.css":
            return self._enviar(200, _ler(os.path.join(AQUI, "estatico", "painel.css")), "text/css; charset=utf-8",
                                [("Cache-Control", "max-age=3600"), ("X-Content-Type-Options", "nosniff")])
        m = re.fullmatch(r"/static/fonts/([a-z0-9-]+\.woff2)", caminho)
        if m:
            p = os.path.join(FONTES, m.group(1))
            if os.path.isfile(p):
                return self._enviar(200, _ler(p), "font/woff2", [("Cache-Control", "max-age=86400")])
            return self._enviar(404)
        tok, usuario = self._sessao()
        if caminho == "/login":
            return self._ir("/agora") if usuario else self._login()
        if not usuario:
            return self._ir("/login")
        slug = caminho.strip("/") or "agora"
        pag = next((p for p in PAGINAS if p.slug == slug), None)
        if not pag:
            return self._html(404, layout("Página não encontrada", _vazio("Escolha uma seção no menu."), csrf=self.ctx.sessoes.csrf(tok), usuario=usuario))
        q = parse_qs(url.query)
        conteudo = pag.get(self.ctx, q, {"csrf": self.ctx.sessoes.csrf(tok), "usuario": usuario}) if pag.estado else pag.get(self.ctx, q)
        self._html(200, layout(pag.titulo, conteudo, slug, self.ctx.sessoes.csrf(tok), usuario))

    def do_POST(self):
        caminho = urlsplit(self.path).path
        form = self._form()
        if form is None:
            return self._enviar(413)
        if caminho == "/login":
            cli = _cliente(self)
            pre = self._cookies().get(COOKIE_PRE, "")
            if not pre or form.get("csrf") != pre:
                return self._login("A página de login expirou. Tente de novo.", 400)
            if not self.ctx.tentativas.pode(cli):
                return self._login("Muitas tentativas. Espere 15 minutos.", 429)
            if not self.ctx.credenciais.conferir(form.get("usuario", ""), form.get("senha", "")):
                self.ctx.tentativas.falhou(cli)
                return self._login("Usuário ou senha incorretos.", 401)
            tok = self.ctx.sessoes.criar(form["usuario"])
            return self._ir("/agora", [self._cookie(COOKIE_SESSAO, tok), self._cookie(COOKIE_PRE, "", 0)])
        tok, usuario = self._sessao()
        if not usuario:
            return self._ir("/login")
        if not self.ctx.sessoes.conferir_csrf(tok, form.get("csrf", "")):
            return self._html(403, layout("Ação recusada", _vazio("O formulário expirou. Recarregue a página e tente de novo.")))
        if caminho == "/sair":
            self.ctx.sessoes.encerrar(tok)
            return self._ir("/login", [self._cookie(COOKIE_SESSAO, "", 0)])
        pag = next((p for p in PAGINAS if "/" + p.slug == caminho and p.post), None)
        if not pag:
            return self._enviar(404)
        if not pag.estado:
            pag.post(self.ctx, form)
            return self._ir("/" + pag.slug)
        erros = pag.post(self.ctx, form, usuario)
        if erros:
            est = {"csrf": self.ctx.sessoes.csrf(tok), "usuario": usuario, "erros": erros, "form": form}
            return self._html(400, layout(pag.titulo, pag.get(self.ctx, {}, est), pag.slug, est["csrf"], usuario))
        self._ir(f"/{pag.slug}?salvo=1")


def servir(ctx, coletor=("127.0.0.1", 8791), painel=("127.0.0.1", 8792)):
    """Sobe os dois servidores em threads; devolve (srv_coletor, srv_painel)."""
    srvs = []
    for endereco, cls in ((coletor, Coletor), (painel, Painel)):
        h = type(cls.__name__, (cls,), {"ctx": ctx})
        s = ThreadingHTTPServer(endereco, h)
        s.daemon_threads = True
        threading.Thread(target=s.serve_forever, daemon=True).start()
        srvs.append(s)
    return tuple(srvs)


def _endereco(v):
    host, porta = v.rsplit(":", 1)
    return host, int(porta)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    admin = os.environ.get("SINTONIZA_ADMIN", "/var/lib/sintoniza/painel-admin.json")
    if "--gerar-senha" in argv:
        arq = os.environ.get("SINTONIZA_ADMIN_SENHA", "/root/.sintoniza-admin-senha")
        gerar_credenciais(os.environ.get("SINTONIZA_ADMIN_USUARIO", "admin"), arq, admin)
        print(f"senha gravada em {arq} (600); hash em {admin}")  # nunca imprime a senha
        return 0
    ctx = Contexto(Banco(os.environ.get("SINTONIZA_AUDIENCIA_DB", "/var/lib/sintoniza/audiencia.db")),
                   Canais(caminhos_grades(os.environ)),
                   Credenciais.ler(admin),
                   anuncios=Armazem(os.environ.get("SINTONIZA_ANUNCIOS", "/var/lib/sintoniza/anuncios.json"),
                                    os.environ.get("SINTONIZA_ANUNCIOS_LOG", "/var/lib/sintoniza/anuncios-log.jsonl"),
                                    carregar_snippets(os.path.join(AQUI, "snippets-aprovados.json"))))
    c, p = servir(ctx, _endereco(os.environ.get("COLETOR_ENDERECO", "127.0.0.1:8791")),
                  _endereco(os.environ.get("PAINEL_ENDERECO", "127.0.0.1:8792")))
    print(f"coletor em {c.server_address}, painel em {p.server_address}", flush=True)
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(main())
