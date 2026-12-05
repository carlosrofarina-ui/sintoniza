#!/usr/bin/env python3
"""Monta data/grade.json a partir de data/fontes.json usando a YouTube Data API v3.

Uso:
  YOUTUBE_API_KEY=... python3 scripts/montar_grade.py [--fontes data/fontes.json] [--saida data/grade.json]
  python3 scripts/montar_grade.py --validar data/grade.json   # checagem offline, sem chave

Resolve channelIds, lê a playlist de uploads de cada criador e mantém só vídeos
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
MAX_PAGINAS = 4          # playlistItems por criador (1 unidade cada)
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


def episodio_valido(it):
    """Retorna o episódio se o vídeo serve para a grade; senão None."""
    st, sn = it.get("status", {}), it.get("snippet", {})
    if st.get("privacyStatus") != "public" or st.get("embeddable") is not True:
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


def videos_do_criador(playlist, meta_seg, api, max_paginas=MAX_PAGINAS, mod=None, canal=None):
    """Episódios válidos e permitidos pela moderação (mod) para o canal."""
    eps, token = [], None
    for _ in range(max_paginas):
        params = {"part": "contentDetails", "playlistId": playlist, "maxResults": LOTE}
        if token:
            params["pageToken"] = token
        r = api.get("playlistItems", **params)
        ids = [x["contentDetails"]["videoId"] for x in r.get("items", [])]
        info = consultar_videos(ids, None, api=api)
        novos = [e for e in (episodio_valido(info[v]) for v in ids if v in info) if e]
        if mod:
            desc = {v: info[v].get("snippet", {}).get("description", "") for v in ids if v in info}
            novos = mod.filtrar(novos, canal or {}, desc)
        eps += novos
        token = r.get("nextPageToken")
        if not token or sum(e["duracao"] for e in eps) >= meta_seg:
            break
    return eps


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


def montar_canal(c, uploads, alvo, api, mod=None):
    """(canal da grade | None, criadores sem vídeos, motivo)."""
    fs = [f for f in c["fontes"] if f.get("channelId") in uploads]
    paginas = c.get("paginas", MAX_PAGINAS)
    listas = [videos_do_criador(uploads[f["channelId"]], alvo * 1.2 / len(fs), api, paginas, mod, c)
             for f in fs]
    sem = [f["nome"] for f, l in zip(fs, listas) if not l]
    eps = cortar(ordenar_kids(listas, c.get("kids")), alvo)
    if not eps:
        return None, sem, "sem fontes resolvidas" if not fs else "sem vídeos válidos"
    canal = {k: v for k, v in c.items() if k not in ("fontes", "paginas")}
    canal["fontes"] = [{"nome": f["nome"], "channelId": f["channelId"]} for f in fs]
    canal["episodios"] = eps
    if mod:
        canal["classificacao"] = mod.classificacao_canal(c)
    return canal, sem, ""


def montar(fontes, chave, http_get=None, hoje=None, alvo_horas=24, mod=None):
    api = Api(chave, http_get)
    hoje = hoje or datetime.date.today().isoformat()
    alvo = alvo_horas * 3600
    resolvidos, falhas = resolver_canais(fontes, api)
    cids = list(dict.fromkeys(f["channelId"] for c in fontes["canais"] for f in c["fontes"]
                              if f.get("channelId")))
    uploads = playlists_de_uploads(cids, api)
    canais, removidos, sem_videos = [], [], []
    for c in fontes["canais"]:
        canal, sem, motivo = montar_canal(c, uploads, alvo, api, mod)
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
    a = p.parse_args(argv)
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
    grade, rel = montar(fontes, chave, http_get=lambda u: _http_get(u), mod=mod)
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
