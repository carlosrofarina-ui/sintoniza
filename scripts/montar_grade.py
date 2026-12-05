#!/usr/bin/env python3
"""Monta data/grade.json a partir de data/fontes.json usando a YouTube Data API v3.

Uso:
  YOUTUBE_API_KEY=... python3 scripts/montar_grade.py [--fontes data/fontes.json] [--saida data/grade.json]
  python3 scripts/montar_grade.py --validar data/grade.json   # checagem offline, sem chave

Mantém só vídeos públicos com status.embeddable == true.
"""
import argparse
import json
import os
import re
import sys
import urllib.parse
import urllib.request

API = "https://www.googleapis.com/youtube/v3/videos"
LOTE = 50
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


def consultar_videos(ids, chave, http_get=None):
    http_get = http_get or _http_get
    itens = {}
    for i in range(0, len(ids), LOTE):
        q = urllib.parse.urlencode({"part": "contentDetails,status,snippet",
                                    "id": ",".join(ids[i:i + LOTE]), "key": chave})
        for it in http_get(f"{API}?{q}").get("items", []):
            itens[it["id"]] = it
    return itens


def montar(fontes, chave, http_get=None):
    todos = list(dict.fromkeys(v for c in fontes["canais"] for v in c["videos"]))
    info = consultar_videos(todos, chave, http_get)
    removidos = set()
    canais = []
    for c in fontes["canais"]:
        eps = []
        for vid in c["videos"]:
            it = info.get(vid)
            ok = it and it["status"].get("embeddable") and it["status"].get("privacyStatus") == "public"
            if not ok:
                removidos.add(vid)
                continue
            eps.append({"videoId": vid, "titulo": it["snippet"]["title"],
                        "canal": it["snippet"].get("channelTitle", ""),
                        "channelId": it["snippet"].get("channelId", ""),
                        "duracao": iso8601_para_segundos(it["contentDetails"]["duration"]),
                        "embeddable": True, "revalidar": False})
        canal = {k: v for k, v in c.items() if k != "videos"}
        canal["episodios"] = eps
        canais.append(canal)
    grade = {"versao": 1, "epoca": fontes["epoca"], "categorias": fontes["categorias"], "canais": canais}
    return grade, {"removidos": sorted(removidos)}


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
    grade, rel = montar(fontes, chave, http_get=lambda u: _http_get(u))
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump(grade, f, ensure_ascii=False, indent=1)
    print(f"grade gravada em {a.saida}; removidos (não incorporáveis/ausentes): {rel['removidos']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
