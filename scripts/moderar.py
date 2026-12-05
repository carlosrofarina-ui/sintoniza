#!/usr/bin/env python3
"""Ferramenta do dono para moderar a grade: edita data/moderacao.json.

Uso:
  python3 scripts/moderar.py bloquear <videoId|URL> --motivo "texto"
  python3 scripts/moderar.py desbloquear <videoId|URL>
  python3 scripts/moderar.py listar
  python3 scripts/moderar.py classificar <fonte> livre|14

O bloqueio vale na próxima execução de scripts/monitorar.py (a cada 6 h) ou de montar_grade.py.
"""
import argparse
import datetime
import json
import os
import re
import sys

PADRAO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "moderacao.json")
ID = re.compile(r"(?:v=|youtu\.be/|/shorts/|/embed/|/live/)?([\w-]{11})(?:[?&#].*)?$")


def extrair_id(texto):
    m = ID.search((texto or "").strip())
    if not m:
        raise ValueError(f"videoId inválido: {texto!r}")
    return m.group(1)


def ler(caminho):
    with open(caminho, encoding="utf-8") as f:
        return json.load(f)


def gravar(caminho, cfg):
    tmp = caminho + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, caminho)


def main(argv=None, hoje=None, out=print):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--arquivo", default=PADRAO)
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("bloquear")
    b.add_argument("video")
    b.add_argument("--motivo", required=True)
    sub.add_parser("desbloquear").add_argument("video")
    sub.add_parser("listar")
    c = sub.add_parser("classificar")
    c.add_argument("fonte")
    c.add_argument("nivel", choices=["livre", "14"])
    a = p.parse_args(argv)
    cfg = ler(a.arquivo)
    lista = cfg.setdefault("bloqueioVideos", [])
    try:
        vid = extrair_id(a.video) if hasattr(a, "video") else None
    except ValueError as e:
        out(f"ERRO: {e}")
        return 2
    if a.cmd == "bloquear":
        if any(x["videoId"] == vid for x in lista):
            out(f"{vid} já estava bloqueado")
            return 0
        lista.append({"videoId": vid, "motivo": a.motivo.strip(),
                      "em": hoje or datetime.date.today().isoformat()})
        gravar(a.arquivo, cfg)
        out(f"bloqueado: {vid} ({a.motivo.strip()})")
    elif a.cmd == "desbloquear":
        restantes = [x for x in lista if x["videoId"] != vid]
        if len(restantes) == len(lista):
            out(f"{vid} não estava bloqueado")
            return 1
        cfg["bloqueioVideos"] = restantes
        gravar(a.arquivo, cfg)
        out(f"desbloqueado: {vid}")
    elif a.cmd == "classificar":
        cfg.setdefault("classificacao", {}).setdefault("fontes", {})[a.fonte] = a.nivel
        gravar(a.arquivo, cfg)
        out(f"classificação de {a.fonte}: {a.nivel}")
    else:
        if not lista:
            out("nenhum vídeo bloqueado")
        for x in lista:
            out(f"{x['videoId']}  {x.get('em', '')}  {x.get('motivo', '')}")
        fontes = cfg.get("classificacao", {}).get("fontes", {})
        for nome, nivel in fontes.items():
            out(f"fonte {nome}: {nivel}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
