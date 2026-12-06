"""Configuração de anúncios (item 34): validação dos IDs públicos, persistência com log e versão pública.

Nada aqui é segredo: são IDs públicos das redes. O padrão é TUDO DESLIGADO.
A versão pública é servida pelo coletor em GET /api/anuncios (o site e o app leem de lá).
"""
import copy
import json
import os
import re
import threading
import time
from datetime import datetime, timezone

ESPACOS = ("player", "guia")          # <aside class="anuncio" data-slot="..."> do index.html
REDES_WEB = ("adsense", "amazon", "outra")  # podem ocupar espaços no site
NOMES = {"adsense": "AdSense", "amazon": "Amazon", "admob": "AdMob", "outra": "Outra rede"}

RE = {
    "adsense_client": re.compile(r"ca-pub-\d{16}"),
    "adsense_slot": re.compile(r"\d{6,12}"),
    "amazon_tag": re.compile(r"[a-z0-9][a-z0-9-]{1,40}-2\d"),
    "admob_app_id": re.compile(r"ca-app-pub-\d{16}~\d{10}"),
    "admob_banner": re.compile(r"ca-app-pub-\d{16}/\d{10}"),
}

PADRAO = {
    "ligado": False,
    "redes": {
        "adsense": {"ligada": False, "client": "", "slots": {e: "" for e in ESPACOS}, "cmp": False},
        "amazon": {"ligada": False, "tag": "", "onelink": False},
        "admob": {"ligada": False, "app_id": "", "banner": ""},
        "outra": {"ligada": False, "snippet": ""},
    },
    "espacos": {e: "" for e in ESPACOS},
}


def carregar_snippets(caminho):
    try:
        with open(caminho, encoding="utf-8") as f:
            lista = json.load(f)
        return [s for s in lista if isinstance(s, dict) and {"id", "nome", "src"} <= set(s)
                and str(s["src"]).startswith("https://")]
    except (OSError, ValueError):
        return []


def validar_form(f, snippets):
    """form (dict de strings) -> (config, erros)."""
    sim = lambda k: f.get(k, "") in ("1", "on", "true")
    txt = lambda k: (f.get(k) or "").strip()
    erros = []
    cfg = copy.deepcopy(PADRAO)
    cfg["ligado"] = sim("ligado")

    a = cfg["redes"]["adsense"]
    a.update(ligada=sim("adsense_ligada"), client=txt("adsense_client"), cmp=sim("adsense_cmp"))
    if a["client"] and not RE["adsense_client"].fullmatch(a["client"]):
        erros.append("AdSense: o ID do editor deve ser ca-pub- seguido de 16 dígitos.")
    if a["ligada"] and not a["client"]:
        erros.append("AdSense: informe o ID do editor (ca-pub-…) para ligar.")
    for e in ESPACOS:
        a["slots"][e] = txt(f"adsense_slot_{e}")
        if a["slots"][e] and not RE["adsense_slot"].fullmatch(a["slots"][e]):
            erros.append(f"AdSense: o bloco do espaço “{e}” deve ter só dígitos (6 a 12).")

    z = cfg["redes"]["amazon"]
    z.update(ligada=sim("amazon_ligada"), tag=txt("amazon_tag").lower(), onelink=sim("amazon_onelink"))
    if z["tag"] and not RE["amazon_tag"].fullmatch(z["tag"]):
        erros.append("Amazon: a tag de associado tem o formato nome-20 (letras, números e hífen).")
    if z["ligada"] and not z["tag"]:
        erros.append("Amazon: informe a tag de associado para ligar.")

    m = cfg["redes"]["admob"]
    m.update(ligada=sim("admob_ligada"), app_id=txt("admob_app_id"), banner=txt("admob_banner"))
    if m["app_id"] and not RE["admob_app_id"].fullmatch(m["app_id"]):
        erros.append("AdMob: o ID do app tem o formato ca-app-pub-…~… (16 e 10 dígitos).")
    if m["banner"] and not RE["admob_banner"].fullmatch(m["banner"]):
        erros.append("AdMob: o bloco de banner tem o formato ca-app-pub-…/… (16 e 10 dígitos).")
    if m["ligada"] and not (m["app_id"] and m["banner"]):
        erros.append("AdMob: informe o ID do app e o bloco de banner para ligar.")

    o = cfg["redes"]["outra"]
    o.update(ligada=sim("outra_ligada"), snippet=txt("outra_snippet"))
    if o["snippet"] and o["snippet"] not in {s["id"] for s in snippets}:
        erros.append("Outra rede: escolha um snippet da lista aprovada.")
    if o["ligada"] and not o["snippet"]:
        erros.append("Outra rede: escolha o snippet aprovado para ligar.")

    for e in ESPACOS:
        r = txt(f"espaco_{e}")
        if r and r not in REDES_WEB:
            erros.append(f"Espaço “{e}”: rede inválida." + (" O AdMob vale só no app." if r == "admob" else ""))
            continue
        cfg["espacos"][e] = r
        if r and not cfg["redes"][r]["ligada"]:
            erros.append(f"Espaço “{e}”: ligue a rede {NOMES[r]} antes de usá-la aqui.")
        if r == "adsense" and not a["slots"][e]:
            erros.append(f"Espaço “{e}”: informe o bloco do AdSense para este espaço.")
    return cfg, erros


def _como_form(cfg):
    """config -> form, para revalidar o que vem do disco."""
    r = cfg.get("redes", {})
    g = lambda rede, k, d="": r.get(rede, {}).get(k, d)
    on = lambda v: "1" if v is True else ""
    f = {"ligado": on(cfg.get("ligado")),
         "adsense_ligada": on(g("adsense", "ligada")), "adsense_client": g("adsense", "client"), "adsense_cmp": on(g("adsense", "cmp")),
         "amazon_ligada": on(g("amazon", "ligada")), "amazon_tag": g("amazon", "tag"), "amazon_onelink": on(g("amazon", "onelink")),
         "admob_ligada": on(g("admob", "ligada")), "admob_app_id": g("admob", "app_id"), "admob_banner": g("admob", "banner"),
         "outra_ligada": on(g("outra", "ligada")), "outra_snippet": g("outra", "snippet")}
    for e in ESPACOS:
        f[f"adsense_slot_{e}"] = (g("adsense", "slots", {}) or {}).get(e, "")
        f[f"espaco_{e}"] = cfg.get("espacos", {}).get(e, "")
    return {k: v if isinstance(v, str) else "" for k, v in f.items()}


def publico(cfg, snippets, versao=0):
    """O que o site/app precisa: sem CSP, sem log, com o src do snippet aprovado resolvido."""
    p = {"ligado": cfg["ligado"], "redes": copy.deepcopy(cfg["redes"]), "espacos": dict(cfg["espacos"]), "versao": versao}
    s = next((x for x in snippets if x["id"] == cfg["redes"]["outra"]["snippet"]), None)
    p["redes"]["outra"] = {"ligada": cfg["redes"]["outra"]["ligada"] and bool(s), "src": s["src"] if s else ""}
    return p


def _achatar(d, prefixo=""):
    for k, v in d.items():
        if isinstance(v, dict):
            yield from _achatar(v, f"{prefixo}{k}.")
        else:
            yield f"{prefixo}{k}", v


class Armazem:
    def __init__(self, arquivo, arquivo_log, snippets):
        self.arquivo, self.arquivo_log, self.snippets = arquivo, arquivo_log, snippets
        self._trava = threading.Lock()
        self._cfg, self._versao = self._ler()

    def _ler(self):
        try:
            with open(self.arquivo, encoding="utf-8") as f:
                bruto = json.load(f)
            cfg, erros = validar_form(_como_form(bruto), self.snippets)
            return (copy.deepcopy(PADRAO) if erros else cfg), int(os.stat(self.arquivo).st_mtime)
        except (OSError, ValueError, AttributeError):
            return copy.deepcopy(PADRAO), 0

    def atual(self):
        return copy.deepcopy(self._cfg)

    def publico(self):
        return publico(self._cfg, self.snippets, self._versao)

    def salvar(self, cfg, quem, agora=None):
        agora = time.time() if agora is None else agora
        with self._trava:
            antes, depois = dict(_achatar(self._cfg)), dict(_achatar(cfg))
            mudancas = [{"campo": k, "de": antes.get(k), "para": v} for k, v in depois.items() if antes.get(k) != v]
            if not mudancas:
                return []
            os.makedirs(os.path.dirname(self.arquivo) or ".", exist_ok=True)
            tmp = self.arquivo + ".tmp"
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o640)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(cfg, f, ensure_ascii=False, indent=2)
            os.chmod(tmp, 0o640)
            os.replace(tmp, self.arquivo)
            quando = datetime.fromtimestamp(agora, timezone.utc).isoformat(timespec="seconds")
            with open(self.arquivo_log, "a", encoding="utf-8") as f:
                f.write(json.dumps({"quando": quando, "quem": quem, "mudancas": mudancas}, ensure_ascii=False) + "\n")
            self._cfg, self._versao = copy.deepcopy(cfg), int(agora)
            return mudancas

    def historico(self, n=10):
        try:
            with open(self.arquivo_log, encoding="utf-8") as f:
                linhas = f.readlines()[-n:]
            return [json.loads(x) for x in reversed(linhas)]
        except (OSError, ValueError):
            return []


# CSP que o Caddy precisa SOMAR à do site quando cada rede é ligada (fonte única: a página do painel
# mostra isto e docs/anuncios-csp.md repete). O <meta> CSP do index.html já inclui estes domínios;
# como o navegador aplica as duas políticas, quem decide de fato é o cabeçalho do Caddy.
CSP_REDES = {
    "adsense": {
        "script-src": ["https://pagead2.googlesyndication.com", "https://*.adtrafficquality.google",
                       "https://www.googletagservices.com"],
        "frame-src": ["https://googleads.g.doubleclick.net", "https://tpc.googlesyndication.com",
                      "https://*.adtrafficquality.google", "https://www.google.com"],
        "img-src": ["https://pagead2.googlesyndication.com", "https://*.g.doubleclick.net",
                    "https://www.google.com", "https://*.adtrafficquality.google"],
        "connect-src": ["https://pagead2.googlesyndication.com", "https://*.adtrafficquality.google",
                        "https://*.g.doubleclick.net"],
    },
    "adsense_cmp": {
        "script-src": ["https://fundingchoicesmessages.google.com"],
        "frame-src": ["https://fundingchoicesmessages.google.com"],
        "connect-src": ["https://fundingchoicesmessages.google.com"],
        "img-src": ["https://fundingchoicesmessages.google.com"],
    },
    "amazon_onelink": {
        "script-src": ["https://z-na.amazon-adsystem.com"],
        "connect-src": ["https://z-na.amazon-adsystem.com"],
    },
}


def csp_necessaria(cfg, snippets):
    """{diretiva: [origens]} a somar no Caddy para a config atual (vazio se nada de web ligado)."""
    if not cfg["ligado"]:
        return {}
    blocos = []
    r = cfg["redes"]
    if r["adsense"]["ligada"]:
        blocos.append(CSP_REDES["adsense"])
        if r["adsense"]["cmp"]:
            blocos.append(CSP_REDES["adsense_cmp"])
    if r["amazon"]["ligada"] and r["amazon"]["onelink"]:
        blocos.append(CSP_REDES["amazon_onelink"])
    if r["outra"]["ligada"]:
        s = next((x for x in snippets if x["id"] == r["outra"]["snippet"]), None)
        if s:
            blocos.append(s.get("csp", {}))
    out = {}
    for b in blocos:
        for k, v in b.items():
            out.setdefault(k, [])
            out[k] += [x for x in v if x not in out[k]]
    return out
