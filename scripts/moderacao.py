"""Moderação de conteúdo da grade (data/moderacao.json).

Regras, nesta ordem: vídeo bloqueado por ID; palavra proibida no título/descrição
(sem maiúsculas/acentos, por palavra inteira; canais kids usam também a lista "kids");
canais kids exigem madeForKids e duração ≤ duracaoMaxMin, salvo coletâneas permitidas.
Classificação etária: "livre" | "14", por canal ou por fonte (nome ou channelId).
"""
import collections
import json
import os
import re
import unicodedata

PADRAO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "moderacao.json")
MOTIVOS = ("bloqueado", "errosPlayer", "palavra", "kidsNaoInfantil", "kidsDuracao")
_NAO_ALNUM = re.compile(r"[^0-9a-z+]+")


def normalizar(texto):
    t = unicodedata.normalize("NFKD", (texto or "").lower())
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    return " " + _NAO_ALNUM.sub(" ", t).strip() + " "


def carregar(caminho=PADRAO):
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f)
    except OSError:
        return {}


class Moderador:
    def __init__(self, cfg=None):
        cfg = cfg or {}
        self.cfg = cfg
        self.bloqueados = {b["videoId"]: b.get("motivo", "") for b in cfg.get("bloqueioVideos", [])}
        self.bloqueados_erros = {}  # automáticos por erros do player (scripts/moderacao_erros.py), fora do git
        pal = cfg.get("bloqueioPalavras", {})
        prep = lambda ws: [normalizar(w) for w in ws if normalizar(w).strip()]
        self.pal_todos, self.pal_kids = prep(pal.get("todos", [])), prep(pal.get("kids", []))
        self.pal_titulo = prep(pal.get("soTitulo", []))
        k = cfg.get("kids", {})
        self.exigir_mfk = k.get("exigirMadeForKids", True)
        self.max_kids = int(k.get("duracaoMaxMin", 60)) * 60
        col = k.get("coletaneasPermitidas", {})
        self.col_videos = set(col.get("videos", []))
        self.col_fontes = {normalizar(x) for x in col.get("fontes", [])}
        self.col_titulo = prep(col.get("palavrasTitulo", []))
        cl = cfg.get("classificacao", {})
        self.cl_padrao = cl.get("padrao", "livre")
        self.cl_canais = cl.get("canais", {})
        self.cl_fontes = {normalizar(k): v for k, v in cl.get("fontes", {}).items()}
        self.contagem = collections.defaultdict(collections.Counter)

    # ---- classificação ----
    def classificacao_fonte(self, nome="", channel_id=""):
        return self.cl_fontes.get(normalizar(channel_id)) or self.cl_fontes.get(normalizar(nome)) or "livre"

    def classificacao_canal(self, canal):
        if canal.get("id") in self.cl_canais:
            return self.cl_canais[canal["id"]]
        fs = canal.get("fontes", [])
        if any(self.classificacao_fonte(f.get("nome", ""), f.get("channelId", "")) == "14" for f in fs):
            return "14"
        return self.cl_padrao

    # ---- filtro ----
    @staticmethod
    def _tem(texto_norm, lista):
        return any(w in texto_norm for w in lista)

    def motivo(self, ep, canal, descricao=""):
        """Motivo do bloqueio do episódio no canal, ou None se pode ir ao ar."""
        if ep.get("videoId") in self.bloqueados:
            return "bloqueado"
        if ep.get("videoId") in self.bloqueados_erros:
            return "errosPlayer"
        kids = bool(canal.get("kids"))
        texto = normalizar(f"{ep.get('titulo', '')} {descricao or ''}")
        if self._tem(normalizar(ep.get("titulo", "")), self.pal_titulo):
            return "palavra"
        if self._tem(texto, self.pal_todos) or (kids and self._tem(texto, self.pal_kids)):
            return "palavra"
        if kids:
            if self.exigir_mfk and ep.get("madeForKids") is not True:
                return "kidsNaoInfantil"
            if ep.get("duracao", 0) > self.max_kids and not self._coletanea(ep):
                return "kidsDuracao"
        return None

    def _coletanea(self, ep):
        return (ep.get("videoId") in self.col_videos or normalizar(ep.get("canal", "")) in self.col_fontes
                or self._tem(normalizar(ep.get("titulo", "")), self.col_titulo))

    def filtrar(self, eps, canal, descricoes=None):
        """Mantém os permitidos e conta os filtrados por canal/motivo."""
        out = []
        for e in eps:
            m = self.motivo(e, canal, (descricoes or {}).get(e.get("videoId"), ""))
            if m:
                self.contagem[canal.get("id", "?")][m] += 1
            else:
                out.append(e)
        return out

    def resumo(self):
        por_motivo = collections.Counter()
        for c in self.contagem.values():
            por_motivo.update(c)
        return {"total": sum(por_motivo.values()), "porMotivo": dict(por_motivo),
                "porCanal": {k: dict(v) for k, v in self.contagem.items() if v}}
