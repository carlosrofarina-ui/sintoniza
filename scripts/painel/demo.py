"""Painel com dados fictícios, para capturas e teste de UI (nunca em produção).
  python3 -m painel.demo <pasta-temporária> <porta-painel>   (rodar de dentro de scripts/)
Usuário demo / senha demo-sintoniza."""
import os
import random
import sys
import threading
import time

from .auth import Credenciais, hash_senha
from .coletor import Banco
from .servico import Canais, Contexto, servir
from .anuncios import Armazem, validar_form

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")


def semear(banco, canais, agora):
    rnd = random.Random(7)
    ids = sorted(canais)
    pesos = {c: rnd.uniform(.2, 3) for c in ids}
    for d in range(30):
        for c in ids:
            for _ in range(int(pesos[c] * rnd.uniform(5, 25) * (1 + d / 40))):
                plat = rnd.choices(["site", "app", "tv"], [6, 3, 1])[0]
                banco.registrar({"tipo": "tempo_assistido", "canal": c, "plataforma": plat, "idioma": "pt-BR", "codigo": 0},
                                agora=agora - (29 - d) * 86400 - 600)
            for _ in range(int(pesos[c] * 3)):
                banco.registrar({"tipo": "sintonia", "canal": c, "plataforma": "site", "idioma": "pt-BR", "codigo": 0},
                                agora=agora - (29 - d) * 86400 - 600)
    for c in ids[:8]:  # hora corrente
        for _ in range(int(pesos[c] * 20)):
            banco.registrar({"tipo": "tempo_assistido", "canal": c, "plataforma": "site", "idioma": "pt-BR", "codigo": 0}, agora=agora)
    for c, cod, n in ((ids[2], 150, 14), (ids[5], 100, 6), (ids[2], 101, 3), (ids[9], 5, 2)):
        for _ in range(n):
            banco.registrar({"tipo": "erro_player", "canal": c, "plataforma": "app", "idioma": "pt-BR", "codigo": cod}, agora=agora)
    for _ in range(40):
        banco.registrar({"tipo": "app_aberto", "canal": "", "plataforma": "app", "idioma": "pt-BR", "codigo": 0}, agora=agora)


if __name__ == "__main__":
    pasta, porta = sys.argv[1], int(sys.argv[2])
    canais = Canais(os.path.join(RAIZ, "data", "grade.json"))
    banco = Banco(os.path.join(pasta, "demo.db"))
    agora = time.time()
    agora = agora_fixo = agora - (agora % 3600) + 2400  # 40 min dentro da hora
    semear(banco, canais.ids(), agora)
    original = banco.audiencia_agora
    banco.audiencia_agora = lambda agora=None: original(agora=agora_fixo)  # relógio fixo: capturas estáveis
    snippets = [{"id": "exemplo", "nome": "Rede de exemplo (aprovada)", "src": "https://ads.exemplo.example/tag.js",
                 "csp": {"script-src": ["https://ads.exemplo.example"]}}]
    arm = Armazem(os.path.join(pasta, "anuncios.json"), os.path.join(pasta, "anuncios-log.jsonl"), snippets)
    if os.environ.get("DEMO_ANUNCIOS") == "ligado":  # estado de exemplo: AdSense + Amazon ligados, com histórico
        cfg, _ = validar_form({"ligado": "1", "adsense_ligada": "1", "adsense_client": "ca-pub-0000000000000000",
                               "adsense_slot_player": "1111111111", "amazon_ligada": "1", "amazon_tag": "sintoniza-20",
                               "espaco_player": "adsense", "espaco_guia": "amazon"}, snippets)
        arm.salvar(cfg, "demo", agora=agora - 3600)
    servir(Contexto(banco, canais, Credenciais("demo", hash_senha("demo-sintoniza")), anuncios=arm),
           ("127.0.0.1", 0), ("127.0.0.1", porta))
    print("pronto", flush=True)
    threading.Event().wait()
