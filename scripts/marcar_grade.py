#!/usr/bin/env python3
"""Marca d'água da grade publicada (nunca a do repositório): licença + identificador derivado do conteúdo.

    python3 scripts/marcar_grade.py <grade.json> <saida.json>

`marca` = <MARCA do projeto>:<hash dos canais>. Uma cópia da grade publicada carrega essa marca; como ela
depende do conteúdo do dia, também diz DE QUANDO é a cópia (comparar com o histórico em /var/lib/sintoniza).
O app ignora campos desconhecidos. Ver scripts/detectar-copia.md.
"""
import hashlib
import json
import os
import sys

MARCA = "sntz-7f3a9c2e-cgrf"  # o mesmo de scripts/build.mjs
TITULAR = "CGRFARINA SERVIÇOS, CNPJ 56.307.067/0001-04"
LICENCA = (f"Sintoniza Play © {TITULAR}. Todos os direitos reservados. Curadoria e grade protegidas "
           "(Lei 9.610/1998); cópia ou reuso proibidos sem autorização. https://sintoniza.38.49.216.109.sslip.io/termos.html")


def marcar(grade: dict) -> dict:
    base = {k: v for k, v in grade.items() if k not in ("licenca", "marca")}
    h = hashlib.sha256(json.dumps(base.get("canais", []), sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]
    return {"licenca": LICENCA, "marca": f"{MARCA}:{h}", **base}


def main(argv=None) -> int:
    ent, sai = (argv if argv is not None else sys.argv[1:])[:2]
    with open(ent, encoding="utf-8") as f:
        g = marcar(json.load(f))
    tmp = sai + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(g, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, sai)
    return 0


if __name__ == "__main__":
    sys.exit(main())
