#!/usr/bin/env python3
"""Servidor estático para os testes do dist/ (job `dist` do CI), com o que em produção vem do backend.

Em produção o Caddy entrega /api/* (painel e coletor) e data/status*.json (gerados pelo monitorar no servidor;
o build os deixa fora: scripts/build.mjs DATA_FORA). Com o http.server puro, cada página logava
"Failed to load resource: 404". Aqui essas rotas respondem como em produção; o resto é estático e um arquivo
que falte no dist/ continua dando 404 de verdade.

Uso: python3 scripts/servidor-teste.py DIR [PORTA]   (127.0.0.1)
"""
import http.server
import json
import os
import sys
from functools import partial

RAIZ_REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANUNCIOS = {"ligado": False}  # mesmo efeito do padrão de produção: tudo desligado
STATUS_PUBLICO = {"geradoEm": "2026-01-01T00:00:00Z", "janelaHoras": 24, "erros24h": {}}


class Manipulador(http.server.SimpleHTTPRequestHandler):
    def _json(self, obj, codigo=200):
        corpo = json.dumps(obj).encode()
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_GET(self):
        caminho = self.path.split("?", 1)[0]
        if caminho == "/api/anuncios":
            return self._json(ANUNCIOS)
        if caminho == "/api/status-publico":
            return self._json(STATUS_PUBLICO)
        if caminho in ("/data/status.json", "/data/status-es.json") and not os.path.exists(self.translate_path(caminho)):
            with open(os.path.join(RAIZ_REPO, caminho.lstrip("/")), "rb") as f:
                return self._json(json.load(f))
        return super().do_GET()

    def do_POST(self):
        if self.path.split("?", 1)[0] == "/api/evento":  # coletor de audiência/erros: aceita e descarta
            self.send_response(204)
            self.end_headers()
            return
        self.send_error(404)

    def log_message(self, *a):
        pass


def main():
    raiz = sys.argv[1] if len(sys.argv) > 1 else "dist"
    porta = int(sys.argv[2]) if len(sys.argv) > 2 else 8090
    http.server.ThreadingHTTPServer(("127.0.0.1", porta), partial(Manipulador, directory=raiz)).serve_forever()


if __name__ == "__main__":
    main()
