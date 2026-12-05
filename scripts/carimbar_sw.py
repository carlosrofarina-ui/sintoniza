#!/usr/bin/env python3
"""Carimba VERSAO e CASCA no sw.js publicado (nunca no repositório).

    python3 scripts/carimbar_sw.py --destino /var/www/sintoniza --repo /root/sintoniza

VERSAO = sintoniza-<commit da última mudança na casca>-<hash do conteúdo da casca>.
Publicações só de grade (data/) não mudam a casca, então geram o mesmo sw.js byte a byte
e o navegador não instala SW novo. Qualquer mudança em HTML/JS/CSS/fontes/imagens gera versão nova.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

# O que entra na casca (pré-cache). data/, i18n/ e config.json são "rede primeiro" no SW.
PADROES = ['index.html', 'manifest.webmanifest', 'js/**/*.js', 'css/**/*.css', 'fonts/*.woff2', 'img/*.svg', 'img/*.png']
CAMINHOS_CASCA_GIT = ['index.html', 'manifest.webmanifest', 'js', 'css', 'fonts', 'img', 'sw.js']
RE_VERSAO = re.compile(r"^const VERSAO = .*// @carimbo:versao$", re.M)
RE_CASCA = re.compile(r"^const CASCA = .*// @carimbo:casca$", re.M)


def listar_casca(raiz: Path) -> list[str]:
    achados = set()
    for p in PADROES:
        achados.update(f.relative_to(raiz).as_posix() for f in raiz.glob(p) if f.is_file())
    return ['./'] + sorted(achados)


def hash_conteudo(raiz: Path, casca: list[str], modelo_sw: str) -> str:
    h = hashlib.sha256(modelo_sw.encode())
    for rel in casca:
        if rel == './':
            continue
        h.update(rel.encode() + b'\0' + (raiz / rel).read_bytes() + b'\0')
    return h.hexdigest()[:10]


def commit_da_casca(repo: Path) -> str:
    try:
        r = subprocess.run(['git', '-C', str(repo), 'log', '-1', '--format=%h', '--', *CAMINHOS_CASCA_GIT],
                           capture_output=True, text=True, check=True)
        return r.stdout.strip() or 'semgit'
    except (OSError, subprocess.CalledProcessError):
        return 'semgit'


def carimbar(modelo_sw: str, versao: str, casca: list[str]) -> str:
    if not RE_VERSAO.search(modelo_sw) or not RE_CASCA.search(modelo_sw):
        raise ValueError('sw.js sem os marcadores @carimbo:versao / @carimbo:casca')
    sw = RE_VERSAO.sub(lambda _: f"const VERSAO = {json.dumps(versao)}; // @carimbo:versao", modelo_sw, count=1)
    return RE_CASCA.sub(lambda _: f"const CASCA = {json.dumps(casca)}; // @carimbo:casca", sw, count=1)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--destino', required=True, type=Path)
    ap.add_argument('--repo', required=True, type=Path)
    a = ap.parse_args(argv)
    modelo = (a.repo / 'sw.js').read_text(encoding='utf-8')
    casca = listar_casca(a.destino)
    versao = f"sintoniza-{commit_da_casca(a.repo)}-{hash_conteudo(a.destino, casca, modelo)}"
    final = carimbar(modelo, versao, casca)
    alvo = a.destino / 'sw.js'
    if alvo.exists() and alvo.read_text(encoding='utf-8') == final:
        print(f'sw.js inalterado ({versao})')
        return 0
    tmp = alvo.with_name('.sw.js.tmp')
    tmp.write_text(final, encoding='utf-8')
    os.replace(tmp, alvo)
    print(f'sw.js carimbado: {versao} ({len(casca)} arquivos na casca)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
