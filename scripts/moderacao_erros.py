"""Moderação automática por erros do player (item 41).

Lê, SÓ PARA LEITURA, o banco do coletor (audiencia.db, tabela erros_video_hora) e decide quais vídeos saem da
grade: N+ erros "não dá para exibir" (100 removido/privado, 101/150 dono não permite incorporar) nas últimas
24 h, em pelo menos X horas distintas — um aparelho ruim numa hora só não derruba vídeo. Códigos 2/5/153/900
(parâmetro, HTML5, origem, travou) ficam de fora: costumam ser do aparelho ou da rede.

As decisões ficam num arquivo de ESTADO (padrão: /var/lib/sintoniza/moderacao-erros.json), não em
data/moderacao.json: são automáticas e temporárias, não curadoria versionada no git. Cada bloqueio vale
VALIDADE_DIAS desde o último erro (depois o vídeo volta a ser testado na próxima atualização diária);
`moderar.py liberar-erros <id>` reverte na hora e impede novo bloqueio pelo mesmo prazo.
"""
import json
import os
import sqlite3
from datetime import datetime, timezone

CODIGOS = (100, 101, 150)
MINIMO = 5
HORAS_DISTINTAS = 3
JANELA_HORAS = 24
VALIDADE_DIAS = 7
FRACAO_MAX_CANAL = 0.3  # mais que isso de um canal de uma vez = problema sistêmico (app/WebView/CI), não do vídeo


def _hora(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H")


def _iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _ts(iso):
    return datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()


def candidatos(db, agora, minimo=MINIMO, horas=HORAS_DISTINTAS, codigos=CODIGOS, janela=JANELA_HORAS):
    """{videoId: {canal, erros, horas, codigos}} dos vídeos que passam dos limites. Banco ausente → {}."""
    if not os.path.exists(db):
        return {}
    try:
        con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
        try:
            marcas = ",".join("?" * len(codigos))
            linhas = con.execute(f"""select video, canal, sum(n), count(distinct hora), group_concat(distinct codigo)
                                     from erros_video_hora where hora > ? and codigo in ({marcas})
                                     group by video, canal having sum(n) >= ? and count(distinct hora) >= ?""",
                                 (_hora(agora - janela * 3600), *codigos, minimo, horas)).fetchall()
        finally:
            con.close()
    except sqlite3.Error:
        return {}  # tabela ainda não existe (coletor antigo) ou banco ilegível: nenhuma decisão
    return {v: {"canal": c, "erros": n, "horas": h, "codigos": sorted(int(x) for x in str(cods).split(","))}
            for v, c, n, h, cods in linhas}


def atualizar(estado, cands, agora, validade=VALIDADE_DIAS):
    """Novo estado: entra/renova quem passou dos limites (se não estiver liberado à mão); vencidos saem."""
    bloq = {k: v for k, v in (estado.get("bloqueados") or {}).items() if _ts(v["ate"]) > agora}
    lib = {k: v for k, v in (estado.get("liberados") or {}).items() if _ts(v["ate"]) > agora}
    for vid, c in cands.items():
        if vid in lib:
            continue
        desde = bloq.get(vid, {}).get("desde", _iso(agora))
        bloq[vid] = {**c, "desde": desde, "ate": _iso(agora + validade * 86400)}
    return {"atualizadoEm": _iso(agora), "regra": {"codigos": list(CODIGOS), "minimo": MINIMO,
            "horasDistintas": HORAS_DISTINTAS, "janelaHoras": JANELA_HORAS, "validadeDias": validade},
            "bloqueados": dict(sorted(bloq.items())), "liberados": dict(sorted(lib.items()))}


def bloqueados(estado, agora):
    """{videoId: motivo legível} vigentes."""
    return {k: f"erros do player ({'/'.join(map(str, v['codigos']))}): {v['erros']} em {v['horas']} h"
            for k, v in (estado.get("bloqueados") or {}).items() if _ts(v["ate"]) > agora}


def conter_sistemico(vig, grade, fracao=FRACAO_MAX_CANAL, minimo=3):
    """Separa os bloqueios que tirariam fração grande demais de um canal: ({vigentes aplicáveis}, {canal: n suspenso}).
    Ex.: 150 em todos os vídeos de um canal costuma ser o player (WebView, origem) ou tráfego de teste — não os vídeos."""
    por_canal = {}
    for c in (grade or {}).get("canais", []):
        ids = {e["videoId"] for e in c.get("episodios", [])}
        ruins = [v for v in vig if v in ids]
        if len(ruins) > max(minimo, fracao * len(ids)):
            por_canal[c["id"]] = ruins
    suspensos = {v for vs in por_canal.values() for v in vs}
    return {k: m for k, m in vig.items() if k not in suspensos}, {c: len(vs) for c, vs in por_canal.items()}


def liberar(estado, video, agora, validade=VALIDADE_DIAS):
    """Reverte o bloqueio na hora e protege o vídeo de novo bloqueio automático por `validade` dias."""
    e = dict(estado)
    e["bloqueados"] = {k: v for k, v in (estado.get("bloqueados") or {}).items() if k != video}
    e["liberados"] = {**(estado.get("liberados") or {}), video: {"em": _iso(agora), "ate": _iso(agora + validade * 86400)}}
    return e


def ler(caminho):
    try:
        with open(caminho, encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def gravar(caminho, estado):
    tmp = f"{caminho}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(estado, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, caminho)
