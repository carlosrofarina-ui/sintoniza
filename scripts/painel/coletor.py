"""Coletor de audiência do Sintoniza Play: validação estrita e agregação por hora em SQLite.

Privacidade: nada bruto é gravado. Cada evento vira +1 num contador
(hora UTC, tipo, canal, plataforma, idioma, código). Não existe coluna de IP, user-agent,
cookie ou id de cliente. O IP só é usado, em memória, pelo limite de taxa, e some em poucos minutos.
"""
import json
import re
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone

TIPOS = {"sintonia", "tempo_assistido", "erro_player", "offline", "app_aberto"}
SEM_CANAL = {"offline", "app_aberto"}  # canal opcional
PLATAFORMAS = {"site", "app", "tv"}
IDIOMAS = {"pt-BR", "es", "en"}
CODIGOS = {2, 5, 100, 101, 150, 153, 900}  # 900 = travou sem tocar (código nosso, não do YouTube)
CAMPOS = {"tipo", "canal", "plataforma", "idioma", "codigo", "video"}
VIDEO_RE = re.compile(r"[A-Za-z0-9_-]{11}")
RETENCAO_VIDEO_DIAS = 30  # erros por vídeo só servem à moderação recente
MAX_CORPO = 512
RETENCAO_DIAS = 396  # 13 meses
MINUTOS_POR_BLOCO = 1  # cada tempo_assistido = 1 minuto assistido


class EventoInvalido(ValueError):
    pass


def validar(corpo, canais, videos=None):
    """Devolve o evento normalizado ou levanta EventoInvalido. `canais`: ids conhecidos.
    `videos`: {canal: set(videoIds)} da grade publicada; `video` só é aceito em erro_player e se for do canal."""
    if not corpo or len(corpo) > MAX_CORPO:
        raise EventoInvalido("tamanho")
    try:
        e = json.loads(corpo)
    except (ValueError, UnicodeDecodeError):
        raise EventoInvalido("json")
    if not isinstance(e, dict) or not e:
        raise EventoInvalido("formato")
    if set(e) - CAMPOS:
        raise EventoInvalido("campo desconhecido")
    tipo = e.get("tipo")
    if tipo not in TIPOS:
        raise EventoInvalido("tipo")
    if e.get("plataforma") not in PLATAFORMAS:
        raise EventoInvalido("plataforma")
    if e.get("idioma") not in IDIOMAS:
        raise EventoInvalido("idioma")
    canal = e.get("canal")
    if canal is None and tipo in SEM_CANAL:
        canal = ""
    elif not isinstance(canal, str) or canal not in canais:
        raise EventoInvalido("canal")
    codigo = e.get("codigo")
    if tipo == "erro_player":
        if type(codigo) is not int or codigo not in CODIGOS:
            raise EventoInvalido("codigo")
    elif codigo is not None:
        raise EventoInvalido("codigo fora de erro_player")
    video = e.get("video")
    if video is not None:
        if (tipo != "erro_player" or type(video) is not str or not VIDEO_RE.fullmatch(video)
                or videos is None or video not in videos.get(canal, ())):
            raise EventoInvalido("video")
    ev = {"tipo": tipo, "canal": canal, "plataforma": e["plataforma"], "idioma": e["idioma"],
          "codigo": codigo or 0}
    if video:
        ev["video"] = video
    return ev


def _hora(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H")


def _dia(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


class Banco:
    def __init__(self, caminho):
        self._db = sqlite3.connect(caminho, check_same_thread=False, isolation_level=None)
        self._trava = threading.Lock()
        self._db.execute("pragma journal_mode=wal")
        self._db.execute("""create table if not exists agregados (
            hora text not null, tipo text not null, canal text not null, plataforma text not null,
            idioma text not null, codigo integer not null, n integer not null,
            primary key (hora, tipo, canal, plataforma, idioma, codigo)) without rowid""")
        # por HORA (não por dia): a moderação automática exige erros em horas distintas (1 aparelho ruim não basta).
        # A tabela antiga por dia (erros_video) fica só para leitura do histórico e some pela retenção.
        self._db.execute("""create table if not exists erros_video_hora (
            hora text not null, canal text not null, video text not null, codigo integer not null, n integer not null,
            primary key (hora, canal, video, codigo)) without rowid""")
        self._db.execute("""create table if not exists erros_video (
            dia text not null, canal text not null, video text not null, codigo integer not null, n integer not null,
            primary key (dia, canal, video, codigo)) without rowid""")
        self._ultima_limpeza = 0

    def fechar(self):
        self._db.close()

    def registrar(self, ev, agora=None):
        agora = time.time() if agora is None else agora
        with self._trava:
            self._db.execute("""insert into agregados values (?,?,?,?,?,?,1)
                on conflict do update set n = n + 1""",
                             (_hora(agora), ev["tipo"], ev["canal"], ev["plataforma"], ev["idioma"], ev["codigo"]))
            if ev.get("video"):
                self._db.execute("""insert into erros_video_hora values (?,?,?,?,1) on conflict do update set n = n + 1""",
                                 (_hora(agora), ev["canal"], ev["video"], ev["codigo"]))
        if agora - self._ultima_limpeza > 3600:
            self.limpar(agora)

    def limpar(self, agora=None):
        agora = time.time() if agora is None else agora
        self._ultima_limpeza = agora
        with self._trava:
            self._db.execute("delete from agregados where hora < ?", (_hora(agora - RETENCAO_DIAS * 86400),))
            self._db.execute("delete from erros_video where dia < ?", (_dia(agora - RETENCAO_VIDEO_DIAS * 86400),))
            self._db.execute("delete from erros_video_hora where hora < ?", (_hora(agora - RETENCAO_VIDEO_DIAS * 86400),))

    def _q(self, sql, args=()):
        with self._trava:
            return self._db.execute(sql, args).fetchall()

    # --- consultas do painel ---
    def audiencia_agora(self, agora=None):
        """Espectadores médios por canal na hora corrente = minutos assistidos / minutos decorridos."""
        agora = time.time() if agora is None else agora
        decorridos = max(1.0, (agora % 3600) / 60)
        linhas = self._q("""select canal, sum(n) from agregados where hora = ? and tipo = 'tempo_assistido'
                            group by canal order by 2 desc""", (_hora(agora),))
        return [(c, round(n * MINUTOS_POR_BLOCO / decorridos, 2)) for c, n in linhas]

    def _desde(self, dias, agora):
        agora = time.time() if agora is None else agora
        return _hora(agora - (dias - 1) * 86400)[:10] + "T00"

    def por_dia(self, dias=30, agora=None, canal=None):
        """[(dia, minutos assistidos)] dos últimos `dias` dias, com zeros nos dias vazios."""
        agora = time.time() if agora is None else agora
        sql = "select substr(hora,1,10), sum(n) from agregados where hora >= ? and tipo = 'tempo_assistido'"
        args = [self._desde(dias, agora)]
        if canal:
            sql += " and canal = ?"; args.append(canal)
        mapa = dict(self._q(sql + " group by 1", args))
        hoje = datetime.fromtimestamp(agora, timezone.utc).date()
        return [((d := (hoje - timedelta(days=i)).isoformat()), mapa.get(d, 0)) for i in range(dias - 1, -1, -1)]

    def por_plataforma(self, dias=30, agora=None):
        return self._q("""select plataforma, sum(n) from agregados where hora >= ? and tipo = 'tempo_assistido'
                          group by 1 order by 2 desc""", (self._desde(dias, agora),))

    def top_canais(self, dias=7, agora=None, limite=10):
        """[(canal, minutos, sintonias)]"""
        return self._q("""select canal, sum(case when tipo='tempo_assistido' then n else 0 end) m,
                                 sum(case when tipo='sintonia' then n else 0 end) s
                          from agregados where hora >= ? and canal != '' group by canal
                          order by m desc, s desc limit ?""", (self._desde(dias, agora), limite))

    def erros(self, dias=7, agora=None):
        return self._q("""select canal, codigo, sum(n) from agregados where hora >= ? and tipo = 'erro_player'
                          group by 1, 2 order by 3 desc, 1""", (self._desde(dias, agora),))

    def erros_24h(self, agora=None):
        """{canal: erros_player nas últimas 24 h (horas cheias)} — agregado público, sem dado pessoal."""
        agora = time.time() if agora is None else agora
        return dict(self._q("""select canal, sum(n) from agregados where hora > ? and tipo = 'erro_player'
                               and canal != '' group by 1""", (_hora(agora - 86400),)))

    def videos_com_erro(self, dias=7, minimo=3, agora=None):
        """[(canal, video, erros)] com pelo menos `minimo` erros em `dias` dias — insumo para a moderação."""
        agora = time.time() if agora is None else agora
        return self._q("""select canal, video, sum(n) from erros_video_hora where hora >= ? group by 1, 2
                          having sum(n) >= ? order by 3 desc, 1, 2""", (_dia(agora - (dias - 1) * 86400), minimo))

    def contagem(self, tipo, dias=7, agora=None):
        r = self._q("select coalesce(sum(n),0) from agregados where hora >= ? and tipo = ?",
                    (self._desde(dias, agora), tipo))
        return r[0][0]


class LimiteTaxa:
    """Janela fixa de 1 min por cliente, só em memória; clientes parados são descartados."""

    def __init__(self, por_minuto=60):
        self.por_minuto = por_minuto
        self._baldes = {}
        self._janela = None
        self._trava = threading.Lock()

    def permitir(self, cliente, agora=None):
        agora = time.monotonic() if agora is None else agora
        janela = int(agora // 60)
        with self._trava:
            if janela != self._janela:  # virou o minuto: esquece todo mundo da janela anterior
                self._baldes, self._janela = {}, janela
            n = self._baldes.get(cliente, 0)
            if n >= self.por_minuto:
                return False
            self._baldes[cliente] = n + 1
            return True
