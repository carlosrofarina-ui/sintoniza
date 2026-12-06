#!/usr/bin/env python3
"""Monitora a saúde da grade do Sintoniza Play e (opcionalmente) a atualiza por completo.

Uso:
  YOUTUBE_API_KEY=... python3 scripts/monitorar.py --grade ESTADO/grade.json --status ESTADO/status.json
  YOUTUBE_API_KEY=... python3 scripts/monitorar.py --completo --fontes data/fontes.json ...

Checagem (modo padrão, ~25 unidades de cota): videos.list em lotes de 50 para todos os
vídeos da grade (existe, público, incorporável), channels.list em lote para os criadores
e a playlist de lives (UULV…) de cada canal com fonte "live". Itens mortos saem da grade e
o deslocamento do canal é recalculado para que o que está no ar "agora" não mude.

--completo: remonta a grade com montar_grade.py (uploads novos) e ancora cada canal no
episódio que estava no ar, depois checa só as lives.

Uma falha da API nunca apaga a grade: o arquivo só é regravado depois de tudo dar certo.
"""
import argparse
import datetime
import json
import os
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import montar_grade as mg  # noqa: E402
import moderacao  # noqa: E402
import moderacao_erros  # noqa: E402

HORAS_MIN = 12           # abaixo disso o canal está "degradado"
LIVE_ITENS = 10          # itens lidos da playlist de lives (1 unidade)
EXECUCOES_DIA = 4        # checagens por dia (monitor a cada 6 h) + 1 atualização diária


def agora_iso(agora_s):
    return datetime.datetime.fromtimestamp(agora_s, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def epoca_s(grade):
    return datetime.datetime.fromisoformat(grade["epoca"].replace("Z", "+00:00")).timestamp()


# ---------- sincronização ----------

def ponto(eps, epoca, desl, agora):
    """(índice, segundo) do episódio no ar; mesma fórmula de js/agenda.js."""
    total = sum(e["duracao"] for e in eps)
    if not total:
        return None
    t = (int(agora - epoca) - desl) % total
    for i, e in enumerate(eps):
        if t < e["duracao"]:
            return i, t
        t -= e["duracao"]
    return None


def ancorar(antigos, desl, novos, epoca, agora):
    """Deslocamento para `novos` que mantém no ar o que estava no ar com `antigos`.

    Se o episódio atual sumiu, entra o próximo sobrevivente, do começo."""
    total = sum(e["duracao"] for e in novos)
    if not total:
        return 0
    p = ponto(antigos, epoca, desl, agora)
    inicio = {}
    acc = 0
    for e in novos:
        inicio.setdefault(e["videoId"], acc)
        acc += e["duracao"]
    alvo = 0
    if p:
        i, t = p
        atual = antigos[i]["videoId"]
        if atual in inicio:
            alvo = inicio[atual] + t
        else:
            for k in range(1, len(antigos) + 1):
                v = antigos[(i + k) % len(antigos)]["videoId"]
                if v in inicio:
                    alvo = inicio[v]
                    break
    return (int(agora - epoca) - alvo) % total


# ---------- checagens ----------

def checar_videos(ids, api):
    """{videoId: motivo} dos vídeos que não servem mais."""
    info = mg.consultar_videos(list(ids), None, api=api)
    mortos = {}
    for v in ids:
        it = info.get(v)
        if not it:
            mortos[v] = "inexistente"
        elif not mg.episodio_valido(it):
            st = it.get("status", {})
            mortos[v] = ("privado" if st.get("privacyStatus") != "public" else
                         "não incorporável" if st.get("embeddable") is not True else
                         "bloqueado na região" if mg.bloqueado_na_regiao(it, mg.PAISES_ALVO) else "inválido")
    return mortos


def checar_canais(cids, api):
    vivos = set()
    cids = list(cids)
    for i in range(0, len(cids), mg.LOTE):
        r = api.get("channels", part="id", id=",".join(cids[i:i + mg.LOTE]), maxResults=mg.LOTE)
        vivos |= {it["id"] for it in r.get("items", [])}
    return vivos


def checar_live(cfg, api, agora):
    """Procura a live 24h no ar pela playlist de lives do canal (UULV…), sem search.list."""
    cid = cfg["channelId"]
    r = api.get("playlistItems", part="contentDetails", playlistId="UULV" + cid[2:], maxResults=LIVE_ITENS)
    ids = [x["contentDetails"]["videoId"] for x in r.get("items", [])]
    info = mg.consultar_videos(ids, None, api=api) if ids else {}
    candidatos = []
    for v in ids:
        it = info.get(v)
        if not it:
            continue
        st, sn = it.get("status", {}), it.get("snippet", {})
        if (sn.get("liveBroadcastContent") == "live" and st.get("embeddable") is True
                and st.get("privacyStatus") == "public"):
            candidatos.append(it)
    pref = (cfg.get("preferir") or "").lower()
    candidatos.sort(key=lambda it: pref not in it["snippet"].get("title", "").lower() if pref else 0)
    base = {k: cfg[k] for k in ("nome", "channelId", "preferir") if k in cfg}
    if not candidatos:
        return {**base, "noAr": False, "verificadoEm": agora_iso(agora)}
    it = candidatos[0]
    return {**base, "noAr": True, "videoId": it["id"], "titulo": it["snippet"].get("title", ""),
            "canal": it["snippet"].get("channelTitle", cfg.get("nome", "")), "verificadoEm": agora_iso(agora)}


# ---------- atualização diária (incremental) ----------

def atualizar(grade, fontes, api, hoje, alvo=24 * 3600, mod=None):
    """Puxa uploads novos gastando pouca cota.

    Canal que já tem ~alvo de programação e os mesmos criadores: lê só a 1ª página de
    uploads de cada criador e consulta apenas os vídeos mais novos que o último já
    conhecido. Canal novo, com criadores trocados ou curto: remontado com montar_grade."""
    cids = list(dict.fromkeys(f["channelId"] for c in fontes["canais"] for f in c["fontes"]
                              if f.get("channelId")))
    uploads = mg.playlists_de_uploads(cids, api)
    antigos = {c["id"]: c for c in grade["canais"]}
    canais = []
    for c in fontes["canais"]:
        fs = [f for f in c["fontes"] if f.get("channelId") in uploads]
        velho = antigos.get(c["id"])
        mesmas = velho and [f["channelId"] for f in velho.get("fontes", [])] == [f["channelId"] for f in fs]
        if not mesmas or sum(e["duracao"] for e in velho["episodios"]) < alvo * 0.9:
            canal, _, _ = mg.montar_canal(c, uploads, alvo, api, mod)
            if not canal and velho:
                canal = velho  # não piora o que já existe
        else:
            conhecidos = {e["videoId"] for e in velho["episodios"]}
            listas = []
            for f in fs:
                r = api.get("playlistItems", part="contentDetails", playlistId=uploads[f["channelId"]],
                            maxResults=mg.LOTE)
                ids = []
                for x in r.get("items", []):
                    v = x["contentDetails"]["videoId"]
                    if v in conhecidos:
                        break
                    ids.append(v)
                info = mg.consultar_videos(ids, None, api=api) if ids else {}
                eps_f = [e for e in (mg.episodio_valido(info[v]) for v in ids if v in info) if e]
                if mod:
                    desc = {v: info[v].get("snippet", {}).get("description", "") for v in ids if v in info}
                    eps_f = mod.filtrar(eps_f, c, desc)
                listas.append(eps_f)
            novos = mg.ordenar_kids(listas, c.get("kids"))
            todos = novos + velho["episodios"]
            if c.get("kids"):
                todos.sort(key=lambda e: not e.get("madeForKids"))
            eps = mg.cortar(todos, alvo * 1.1) if novos else velho["episodios"]
            canal = {k: v for k, v in c.items() if k not in ("fontes", "paginas")}
            canal["fontes"] = [{"nome": f["nome"], "channelId": f["channelId"]} for f in fs]
            canal["episodios"] = eps
        if canal:
            canais.append(canal)
    return {"versao": 1, "epoca": fontes["epoca"], "validadoEm": hoje,
            "categorias": fontes["categorias"], "canais": canais}


# ---------- estado ----------

def classificar(horas, erro_fonte, live_no_ar=False):
    if horas <= 0 and not live_no_ar:
        return "fora"
    if erro_fonte or (horas < HORAS_MIN and not live_no_ar):
        return "degradado"
    return "ok"


def transicoes(anterior, atual):
    """Alertas para canais que passaram a ficar fora/degradado."""
    antes = {k: v.get("estado") for k, v in (anterior or {}).get("canais", {}).items()}
    out = []
    for cid, c in atual["canais"].items():
        novo, velho = c["estado"], antes.get(cid, "ok")
        if novo != velho and novo in ("fora", "degradado"):
            out.append({"canal": cid, "nome": c.get("nome", cid), "de": velho, "para": novo,
                        "motivo": c.get("motivo", "")})
    return out


def enviar_alertas(alertas, url, post=None, log=print):
    for a in alertas:
        msg = f"ALERTA canal {a['canal']} ({a['nome']}): {a['de']} → {a['para']} — {a['motivo']}"
        log(msg)
        if not url:
            continue
        try:
            (post or _post_json)(url, a)
        except Exception as e:  # alerta nunca derruba o monitor
            log(f"falha ao enviar alerta: {type(e).__name__}")


def _post_json(url, dados):
    req = urllib.request.Request(url, data=json.dumps(dados, ensure_ascii=False).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    urllib.request.urlopen(req, timeout=15).close()


# ---------- execução ----------

def monitorar(grade, api, agora, anterior=None, checar_eps=True, fontes=None, mod=None):
    """Retorna (grade nova, status). Lança exceção se a API falhar (nada é gravado).

    Com mod (moderacao.Moderador), episódios bloqueados saem da grade (o "agora" é
    reancorado) e o status registra os filtrados por motivo, acumulados por canal."""
    mod = mod or moderacao.Moderador()
    epoca = epoca_s(grade)
    canais = grade["canais"]
    lives_cfg = {c["id"]: c["live"] for c in (fontes or grade)["canais"] if c.get("live")}
    mortos = checar_videos({e["videoId"] for c in canais for e in c["episodios"]}, api) if checar_eps else {}
    cids = {f["channelId"] for c in canais for f in c.get("fontes", []) if f.get("channelId")}
    cids |= {l["channelId"] for l in lives_cfg.values()}
    vivos = checar_canais(cids, api) if cids else set()
    ant = (anterior or {}).get("canais", {})
    novos, status = [], {}
    for c in canais:
        vivos_eps = [e for e in c["episodios"] if e["videoId"] not in mortos]
        rem = len(c["episodios"]) - len(vivos_eps)
        eps = mod.filtrar(vivos_eps, c)
        c2 = dict(c, episodios=eps, classificacao=mod.classificacao_canal(c))
        c2["deslocamento"] = ancorar(c["episodios"], c.get("deslocamento", 0), eps, epoca, agora) if eps else 0
        live = None
        if c["id"] in lives_cfg:
            live = checar_live(lives_cfg[c["id"]], api, agora)
            c2["live"] = live
        sem_fonte = [f["nome"] for f in c.get("fontes", []) if f.get("channelId") not in vivos]
        horas = round(sum(e["duracao"] for e in eps) / 3600, 1)
        no_ar = bool(live and live["noAr"])
        estado = classificar(horas, bool(sem_fonte), no_ar)
        motivo = ("sem vídeos válidos" if not eps else
                  f"fonte com erro: {', '.join(sem_fonte)}" if sem_fonte else
                  f"só {horas} h de programação" if horas < HORAS_MIN else "")
        status[c["id"]] = {
            "nome": c["nome"], "numero": c["numero"], "categoria": c["categoria"], "estado": estado,
            "horasDisponiveis": horas, "videos": len(eps),
            "videosRemovidos": ant.get(c["id"], {}).get("videosRemovidos", 0) + rem,
            "removidosNestaChecagem": rem,
            "live": "n/a" if live is None else ("no_ar" if no_ar else "fora"),
            "ultimaChecagem": agora_iso(agora), "motivo": motivo,
            "classificacao": c2["classificacao"],
            "filtrados": _somar(ant.get(c["id"], {}).get("filtrados"), mod.contagem.get(c["id"])),
        }
        if eps or no_ar:
            novos.append(c2)
    grade2 = dict(grade, canais=novos, checadoEm=agora_iso(agora))
    st = {"geradoEm": agora_iso(agora), "modo": "completo" if not checar_eps else "checagem",
          "cota": {"execucao": api.cota}, "canais": status,
          "moderacao": {"filtradosNestaExecucao": mod.resumo()["porMotivo"],
                        "filtradosTotal": _somar(*(s["filtrados"] for s in status.values()))}}
    return grade2, st


def _somar(*contagens):
    out = {}
    for c in contagens:
        for k, v in (c or {}).items():
            out[k] = out.get(k, 0) + v
    return out


def estimar_cota_dia(cota_checagem, cota_completa):
    return cota_checagem * EXECUCOES_DIA + cota_completa


def gravar_json(caminho, dados):
    tmp = caminho + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, caminho)  # atômico: o site nunca lê um arquivo pela metade


def ler_json(caminho, padrao=None):
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return padrao


def moderar_por_erros(a, env, agora, grade=None):
    """Atualiza o estado dos bloqueios automáticos (se houver banco do coletor) e devolve os vigentes. Nunca derruba o monitor."""
    pasta = os.path.dirname(os.path.abspath(a.grade))
    db = a.erros_db or env.get("SINTONIZA_AUDIENCIA_DB") or os.path.join(pasta, "audiencia.db")
    arq = a.erros_estado or os.path.join(pasta, "moderacao-erros.json")
    try:
        estado = moderacao_erros.ler(arq)
        if os.path.exists(db):
            estado = moderacao_erros.atualizar(estado, moderacao_erros.candidatos(db, agora), agora)
            moderacao_erros.gravar(arq, estado)
        vig, sistemicos = moderacao_erros.conter_sistemico(moderacao_erros.bloqueados(estado, agora), grade)
        for cid, n in sistemicos.items():
            print(f"aviso: {n} vídeos do canal {cid} com erros do player — parece sistêmico (player/app/teste); "
                  "nada removido automaticamente, revisar", file=sys.stderr)
        for v, m in vig.items():
            print(f"  moderação automática: {v} fora da grade ({m})")
        return vig
    except Exception as e:  # noqa: BLE001 — moderação automática é extra; o monitor segue sem ela
        print(f"aviso: moderação por erros ignorada: {type(e).__name__}: {e}", file=sys.stderr)
        return {}


def main(argv=None, env=None, http_get=None, post=None, agora=None):
    env = os.environ if env is None else env
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--grade", required=True, help="grade atual (lida e regravada)")
    p.add_argument("--status", required=True)
    p.add_argument("--fontes", default="data/fontes.json")
    p.add_argument("--completo", action="store_true", help="atualização diária: puxa uploads novos")
    p.add_argument("--reconstruir", action="store_true", help="com --completo: remonta tudo do zero")
    p.add_argument("--moderacao", default=moderacao.PADRAO)
    p.add_argument("--erros-db", default=None,
                   help="banco do coletor (só leitura); padrão: SINTONIZA_AUDIENCIA_DB ou audiencia.db ao lado da grade")
    p.add_argument("--erros-estado", default=None,
                   help="bloqueios automáticos por erros do player; padrão: moderacao-erros.json ao lado da grade")
    a = p.parse_args(argv)
    agora = agora or time.time()
    try:
        chave = mg.chave_api(env)
    except mg.ErroConfig as e:
        print(f"ERRO: {e}", file=sys.stderr)
        return 2
    grade = ler_json(a.grade)
    if not grade:
        print(f"ERRO: grade ilegível em {a.grade}", file=sys.stderr)
        return 2
    anterior = ler_json(a.status, {})
    fontes = ler_json(a.fontes)
    api = mg.Api(chave, http_get)
    mg.PAISES_ALVO = mg.paises_das_fontes(a.fontes)  # grade ES: CO/AR/MX; PT: BR
    mod = moderacao.Moderador(moderacao.carregar(a.moderacao))
    mod.bloqueados_erros = moderar_por_erros(a, env, agora, grade)
    try:
        if a.completo:
            hoje = datetime.date.fromtimestamp(agora).isoformat()
            if a.reconstruir:
                nova, rel = mg.montar(fontes, chave, http_get=http_get or mg._http_get, hoje=hoje, mod=mod)
                api.cota += rel["cota"]
            else:
                nova = atualizar(grade, fontes, api, hoje, mod=mod)
            if not nova["canais"]:
                raise RuntimeError("montagem devolveu grade vazia")
            antigos = {c["id"]: c for c in grade["canais"]}
            epoca = epoca_s(nova)
            for c in nova["canais"]:
                velho = antigos.get(c["id"])
                if velho and velho["episodios"]:
                    c["deslocamento"] = ancorar(velho["episodios"], velho.get("deslocamento", 0),
                                                c["episodios"], epoca, agora)
            grade = nova
        grade2, st = monitorar(grade, api, agora, anterior, checar_eps=not a.completo, fontes=fontes, mod=mod)
    except Exception as e:  # mantém a última grade boa
        print(f"ERRO: checagem abortada, grade mantida: {type(e).__name__}: {e}".replace(chave, "***"),
              file=sys.stderr)
        if anterior:
            anterior["ultimoErro"] = {"em": agora_iso(agora), "erro": type(e).__name__}
            gravar_json(a.status, anterior)
        return 1
    erros = mg.validar_grade(grade2)
    if erros or not grade2["canais"]:
        print("ERRO: grade resultante inválida, mantida a anterior: " + "; ".join(erros[:5]), file=sys.stderr)
        return 1
    ultima = (anterior.get("cota") or {})
    st["cota"]["ultimaChecagem"] = st["cota"]["execucao"] if not a.completo else ultima.get("ultimaChecagem", 30)
    st["cota"]["ultimaCompleta"] = st["cota"]["execucao"] if a.completo else ultima.get("ultimaCompleta", 115)
    st["cota"]["estimadaDia"] = estimar_cota_dia(st["cota"]["ultimaChecagem"], st["cota"]["ultimaCompleta"])
    gravar_json(a.grade, grade2)
    gravar_json(a.status, st)
    enviar_alertas(transicoes(anterior, st), env.get("ALERTA_WEBHOOK_URL", "").strip(), post)
    for cid, c in st["canais"].items():
        print(f"  {c['numero']} {cid}: {c['estado']}, {c['horasDisponiveis']} h, {c['videos']} vídeos, "
              f"-{c['removidosNestaChecagem']}, live {c['live']}" + (f" ({c['motivo']})" if c["motivo"] else ""))
    print(f"cota: {st['cota']['execucao']} unidades nesta execução; ~{st['cota']['estimadaDia']}/dia")
    return 0


if __name__ == "__main__":
    sys.exit(main())
