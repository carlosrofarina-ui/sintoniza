#!/usr/bin/env python3
"""Monta data/grade.json a partir de data/fontes.json usando a YouTube Data API v3.

Uso:
  YOUTUBE_API_KEY=... python3 scripts/montar_grade.py [--fontes data/fontes.json] [--saida data/grade.json]
  python3 scripts/montar_grade.py --validar data/grade.json   # checagem offline, sem chave

Resolve channelIds, lê a playlist de uploads de cada criador (ou a playlistId da fonte) e mantém só vídeos
públicos, incorporáveis, não-live e com duração >= 60 s, até ~24 h por canal.
"""
import argparse
import datetime
import json
import os
import re
import sys
import urllib.parse
import urllib.request

import moderacao

BASE = "https://www.googleapis.com/youtube/v3"
API = BASE + "/videos"
LOTE = 50
MIN_SEGUNDOS = 60        # abaixo disso é short
# Países que precisam conseguir assistir (contentDetails.regionRestriction). A grade ES tem foco CO/AR/MX (item 37).
PAISES_PT = ("BR",)
PAISES_ES = ("CO", "AR", "MX")
PAISES_EN = ("US", "GB", "CA")  # grade EN (roadmap v3)
PAISES_ALVO = PAISES_PT  # definido por main()/monitorar a partir do arquivo de fontes


def paises_das_fontes(caminho):
    """fontes-es.json → países da grade ES; fontes-en.json → EN; qualquer outro → Brasil."""
    nome = os.path.basename(str(caminho))
    if nome.startswith("fontes-es"):
        return PAISES_ES
    return PAISES_EN if nome.startswith("fontes-en") else PAISES_PT


def bloqueado_na_regiao(it, paises):
    rr = (it.get("contentDetails") or {}).get("regionRestriction") or {}
    if "allowed" in rr and any(p not in rr["allowed"] for p in paises):
        return True
    return any(p in rr.get("blocked", []) for p in paises)
MAX_PAGINAS = 4          # playlistItems por criador (1 unidade cada)
KIDS_MAX_PAGINAS = 8     # canais kids filtrados: busca mais fundo, balanceando criadores
CUSTO = {"search": 100}  # demais endpoints usados custam 1 unidade
_ISO = re.compile(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$")


class ErroConfig(Exception):
    pass


def iso8601_para_segundos(texto):
    m = _ISO.match(texto or "")
    if not m:
        raise ValueError(f"duração inválida: {texto!r}")
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return d * 86400 + h * 3600 + mi * 60 + s


def chave_api(env):
    chave = env.get("YOUTUBE_API_KEY", "").strip()
    if not chave:
        raise ErroConfig("defina a variável de ambiente YOUTUBE_API_KEY")
    return chave


def _http_get(url):
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


class Api:
    """Cliente mínimo da Data API v3 que estima a cota gasta."""

    def __init__(self, chave, http_get=None):
        self.chave = chave
        self.http_get = http_get or _http_get
        self.cota = 0

    def get(self, rota, **params):
        params["key"] = self.chave
        self.cota += CUSTO.get(rota, 1)
        return self.http_get(f"{BASE}/{rota}?{urllib.parse.urlencode(params)}")


def consultar_videos(ids, chave, http_get=None, api=None):
    api = api or Api(chave, http_get)
    itens = {}
    for i in range(0, len(ids), LOTE):
        r = api.get("videos", part="contentDetails,status,snippet", id=",".join(ids[i:i + LOTE]))
        for it in r.get("items", []):
            itens[it["id"]] = it
    return itens


def episodio_valido(it, paises=None):
    """Retorna o episódio se o vídeo serve para a grade; senão None. Bloqueado em algum país-alvo também não serve."""
    st, sn = it.get("status", {}), it.get("snippet", {})
    if st.get("privacyStatus") != "public" or st.get("embeddable") is not True:
        return None
    if bloqueado_na_regiao(it, PAISES_ALVO if paises is None else paises):
        return None
    if sn.get("liveBroadcastContent", "none") != "none":
        return None
    try:
        dur = iso8601_para_segundos(it.get("contentDetails", {}).get("duration"))
    except ValueError:
        return None
    if dur < MIN_SEGUNDOS:
        return None
    return {"videoId": it["id"], "titulo": sn.get("title", ""),
            "canal": sn.get("channelTitle", ""), "channelId": sn.get("channelId", ""),
            "duracao": dur, "embeddable": True, "madeForKids": bool(st.get("madeForKids"))}


def resolver_canais(fontes, api):
    """Preenche channelId pelo vídeo de exemplo; search.list só como último recurso."""
    pendentes = [f for c in fontes["canais"] for f in c["fontes"] if not f.get("channelId")]
    info = consultar_videos([f["videoExemplo"] for f in pendentes], None, api=api)
    resolvidos, falhas = {}, []
    for f in pendentes:
        it = info.get(f["videoExemplo"])
        cid = it and it["snippet"].get("channelId")
        if not cid:
            r = api.get("search", part="snippet", type="channel", q=f["nome"], maxResults=1)
            itens = r.get("items", [])
            cid = itens[0]["id"].get("channelId") if itens else None
        if cid:
            f["channelId"] = resolvidos[f["nome"]] = cid
        else:
            falhas.append(f["nome"])
    return resolvidos, falhas


def playlists_de_uploads(ids, api):
    out = {}
    for i in range(0, len(ids), LOTE):
        r = api.get("channels", part="contentDetails", id=",".join(ids[i:i + LOTE]), maxResults=LOTE)
        for it in r.get("items", []):
            out[it["id"]] = it["contentDetails"]["relatedPlaylists"]["uploads"]
    return out


def playlist_da_fonte(f, uploads):
    """Playlist lida para a fonte: a específica (playlistId) ou a de uploads do canal."""
    if not f.get("channelId"):
        return None
    return f.get("playlistId") or uploads.get(f["channelId"])


def canais_para_uploads(fontes):
    """channelIds cujas playlists de uploads precisam ser resolvidas (fontes sem playlistId)."""
    return list(dict.fromkeys(f["channelId"] for c in fontes["canais"] for f in c["fontes"]
                              if f.get("channelId") and not f.get("playlistId")))


def fonte_publica(f):
    out = {"nome": f["nome"], "channelId": f["channelId"]}
    if f.get("playlistId"):
        out["playlistId"] = f["playlistId"]
    return out


def dentro_da_duracao(eps, canal):
    """duracaoMaxMin do canal (config de fontes): descarta vídeos longos demais (ex.: maratonas de 8 h)."""
    limite = (canal or {}).get("duracaoMaxMin")
    return [e for e in eps if e["duracao"] <= limite * 60] if limite else eps


CONFIG_MONTAGEM = ("fontes", "paginas", "duracaoMaxMin")


def pagina_do_criador(playlist, api, token=None, mod=None, canal=None):
    """Uma página de uploads: (episódios válidos e permitidos pela moderação, próximo token)."""
    params = {"part": "contentDetails", "playlistId": playlist, "maxResults": LOTE}
    if token:
        params["pageToken"] = token
    r = api.get("playlistItems", **params)
    ids = [x["contentDetails"]["videoId"] for x in r.get("items", [])]
    info = consultar_videos(ids, None, api=api)
    novos = dentro_da_duracao([e for e in (episodio_valido(info[v]) for v in ids if v in info) if e], canal)
    if mod:
        desc = {v: info[v].get("snippet", {}).get("description", "") for v in ids if v in info}
        novos = mod.filtrar(novos, canal or {}, desc)
    return novos, r.get("nextPageToken")


def videos_do_criador(playlist, meta_seg, api, max_paginas=MAX_PAGINAS, mod=None, canal=None):
    """Episódios válidos e permitidos pela moderação (mod) para o canal."""
    eps, token = [], None
    for _ in range(max_paginas):
        novos, token = pagina_do_criador(playlist, api, token, mod, canal)
        eps += novos
        if not token or sum(e["duracao"] for e in eps) >= meta_seg:
            break
    return eps


def videos_kids(fs, uploads, alvo, api, mod, canal, max_paginas=KIDS_MAX_PAGINAS, limite_cota=None):
    """Canal kids: com a moderação, muitos uploads são descartados (não madeForKids, longos).

    Busca página a página, sempre no criador com menos horas aproveitadas que ainda tem
    uploads, até o canal somar alvo (com folga), cada criador esgotar max_paginas ou a cota
    passar de limite_cota. Retorna (listas por criador, páginas lidas por criador)."""
    listas = [[] for _ in fs]
    tokens, paginas = [None] * len(fs), [0] * len(fs)
    ativos = set(range(len(fs)))
    meta = alvo * 1.1
    while ativos and sum(e["duracao"] for l in listas for e in l) < meta:
        if limite_cota is not None and api.cota + 2 > limite_cota:
            break
        i = min(ativos, key=lambda k: (sum(e["duracao"] for e in listas[k]), k))
        novos, tokens[i] = pagina_do_criador(playlist_da_fonte(fs[i], uploads), api, tokens[i], mod, canal)
        listas[i] += novos
        paginas[i] += 1
        sem_infantil = paginas[i] >= 2 and not listas[i]  # criador sem nada aproveitável: não insiste
        if not tokens[i] or paginas[i] >= max_paginas or sem_infantil:
            ativos.discard(i)
    return listas, paginas


def intercalar(listas):
    out, i = [], 0
    while any(i < len(l) for l in listas):
        out += [l[i] for l in listas if i < len(l)]
        i += 1
    return out


def ordenar_kids(listas, kids):
    """Infantil: madeForKids primeiro, dentro de cada criador e no geral."""
    if kids:
        listas = [sorted(l, key=lambda e: not e["madeForKids"]) for l in listas]
    todos = intercalar(listas)
    if kids:
        todos.sort(key=lambda e: not e["madeForKids"])
    return todos


def cortar(todos, alvo):
    eps, total = [], 0
    for e in todos:
        if total >= alvo:
            break
        eps.append(e)
        total += e["duracao"]
    return eps


def montar_canal(c, uploads, alvo, api, mod=None, limite_cota=None):
    """(canal da grade | None, criadores sem vídeos, motivo)."""
    fs = [f for f in c["fontes"] if playlist_da_fonte(f, uploads)]
    if c.get("kids") and mod and fs:
        listas, _ = videos_kids(fs, uploads, alvo, api, mod, c, max(c.get("paginas", 0), KIDS_MAX_PAGINAS),
                                limite_cota)
    else:
        paginas = c.get("paginas", MAX_PAGINAS)
        listas = [videos_do_criador(playlist_da_fonte(f, uploads), alvo * 1.2 / len(fs), api, paginas, mod, c)
                  for f in fs]
    sem = [f["nome"] for f, l in zip(fs, listas) if not l]
    eps = cortar(ordenar_kids(listas, c.get("kids")), alvo)
    if not eps:
        return None, sem, "sem fontes resolvidas" if not fs else "sem vídeos válidos"
    canal = {k: v for k, v in c.items() if k not in CONFIG_MONTAGEM}
    canal["fontes"] = [fonte_publica(f) for f in fs]
    canal["episodios"] = eps
    if mod:
        canal["classificacao"] = mod.classificacao_canal(c)
    return canal, sem, ""


def montar(fontes, chave, http_get=None, hoje=None, alvo_horas=24, mod=None, limite_cota=None):
    api = Api(chave, http_get)
    hoje = hoje or datetime.date.today().isoformat()
    alvo = alvo_horas * 3600
    resolvidos, falhas = resolver_canais(fontes, api)
    uploads = playlists_de_uploads(canais_para_uploads(fontes), api)
    canais, removidos, sem_videos = [], [], []
    # kids por último: a busca funda deles usa só a cota que sobrar até limite_cota
    feitos = {}
    for c in sorted(fontes["canais"], key=lambda c: bool(c.get("kids"))):
        feitos[c["id"]] = montar_canal(c, uploads, alvo, api, mod, limite_cota)
    for c in fontes["canais"]:
        canal, sem, motivo = feitos[c["id"]]
        sem_videos += sem
        if canal:
            canais.append(canal)
        else:
            removidos.append({"id": c["id"], "motivo": motivo})
    grade = {"versao": 1, "epoca": fontes["epoca"], "validadoEm": hoje,
             "categorias": fontes["categorias"], "canais": canais}
    rel = {"resolvidos": resolvidos, "naoResolvidos": falhas, "canaisRemovidos": removidos,
           "criadoresSemVideos": sem_videos,
           "cota": api.cota}
    if mod:
        rel["moderacao"] = mod.resumo()
    return grade, rel


def mesclar(base, nova, ids, mod=None):
    """Grade com os canais `ids` vindos de `nova` e os demais de `base` (moderados offline)."""
    novos = {c["id"]: c for c in nova["canais"]}
    canais = []
    for c in base["canais"]:
        if c["id"] in ids:
            if c["id"] in novos:
                canais.append(novos.pop(c["id"]))
            continue
        c = dict(c)
        if mod:
            c["episodios"] = mod.filtrar(c["episodios"], c)
            c["classificacao"] = mod.classificacao_canal(c)
        if c["episodios"]:
            canais.append(c)
    canais += novos.values()
    return dict(base, validadoEm=nova["validadoEm"], canais=canais)


def validar_grade(grade):
    erros = []
    for campo in ("versao", "epoca", "categorias", "canais"):
        if campo not in grade:
            erros.append(f"campo ausente: {campo}")
    for c in grade.get("canais", []):
        if not c.get("episodios"):
            erros.append(f"canal {c.get('id')} sem episódios")
        for e in c.get("episodios", []):
            if not re.fullmatch(r"[\w-]{11}", e.get("videoId", "")):
                erros.append(f"{c.get('id')}: videoId inválido {e.get('videoId')!r}")
            if not isinstance(e.get("duracao"), int) or e["duracao"] <= 0:
                erros.append(f"{c.get('id')}/{e.get('videoId')}: duração inválida")
    return erros


def main(argv=None, env=None):
    env = os.environ if env is None else env
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--fontes", default="data/fontes.json")
    p.add_argument("--saida", default="data/grade.json")
    p.add_argument("--validar", metavar="GRADE")
    p.add_argument("--moderacao", default=moderacao.PADRAO)
    p.add_argument("--limite-cota", type=int, default=None, help="teto de unidades para as buscas extras dos canais kids")
    p.add_argument("--so-canais", metavar="IDS", help="remonta só estes canais (vírgula); os demais vêm de --saida, moderados")
    a = p.parse_args(argv)
    global PAISES_ALVO
    PAISES_ALVO = paises_das_fontes(a.fontes)
    if a.validar:
        with open(a.validar, encoding="utf-8") as f:
            erros = validar_grade(json.load(f))
        for e in erros:
            print("ERRO:", e, file=sys.stderr)
        print("grade válida" if not erros else f"{len(erros)} erro(s)")
        return 1 if erros else 0
    try:
        chave = chave_api(env)
    except ErroConfig as e:
        print(f"ERRO: {e}", file=sys.stderr)
        return 2
    with open(a.fontes, encoding="utf-8") as f:
        fontes = json.load(f)
    mod = moderacao.Moderador(moderacao.carregar(a.moderacao))
    ids = set(a.so_canais.split(",")) if a.so_canais else None
    alvo_fontes = dict(fontes, canais=[c for c in fontes["canais"] if c["id"] in ids]) if ids else fontes
    grade, rel = montar(alvo_fontes, chave, http_get=lambda u: _http_get(u), mod=mod, limite_cota=a.limite_cota)
    if ids:
        with open(a.saida, encoding="utf-8") as f:
            grade = mesclar(json.load(f), grade, ids, mod)
        rel["moderacao"] = mod.resumo()
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump(grade, f, ensure_ascii=False, indent=1)
        f.write("\n")
    if rel["resolvidos"]:  # guarda os channelIds para não gastar cota de novo
        with open(a.fontes, "w", encoding="utf-8") as f:
            json.dump(fontes, f, ensure_ascii=False, indent=1)
            f.write("\n")
    print(f"grade gravada em {a.saida}")
    for c in grade["canais"]:
        h = sum(e["duracao"] for e in c["episodios"]) / 3600
        print(f"  {c['id']}: {len(c['episodios'])} vídeos, {h:.1f} h, {len(c['fontes'])} criadores")
    print(json.dumps(rel, ensure_ascii=False, indent=1))
    print(f"cota estimada: {rel['cota']} unidades")
    return 0


if __name__ == "__main__":
    sys.exit(main())
