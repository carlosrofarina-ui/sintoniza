import http.client
import json
import os
import re
import tempfile
import unittest
from urllib.parse import urlencode

from painel.auth import Credenciais, hash_senha
from painel.coletor import Banco, LimiteTaxa
from painel.anuncios import Armazem
from painel.servico import Canais, Contexto, servir, registrar_pagina, PAGINAS

SENHA = "senha-de-teste-longa"


class Http(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        grade = os.path.join(cls.dir.name, "grade.json")
        with open(grade, "w") as f:
            json.dump({"canais": [{"id": "musica", "numero": 101, "nome": "Música", "episodios": [{"videoId": "abcdefghijk"}]}]}, f)
        cls.ctx = Contexto(Banco(os.path.join(cls.dir.name, "a.db")), Canais(grade),
                           Credenciais("admin", hash_senha(SENHA)), limite=LimiteTaxa(5),
                           anuncios=Armazem(os.path.join(cls.dir.name, "anuncios.json"),
                                            os.path.join(cls.dir.name, "anuncios-log.jsonl"), []))
        cls.col, cls.pai = servir(cls.ctx, ("127.0.0.1", 0), ("127.0.0.1", 0))

    @classmethod
    def tearDownClass(cls):
        for s in (cls.col, cls.pai):
            s.shutdown(); s.server_close()
        cls.dir.cleanup()

    def req(self, srv, metodo, caminho, corpo=None, headers=None):
        c = http.client.HTTPConnection(*srv.server_address, timeout=5)
        c.request(metodo, caminho, body=corpo, headers=headers or {})
        r = c.getresponse()
        return r, r.read().decode()

    def evento(self, d, ip):
        return self.req(self.col, "POST", "/api/evento", json.dumps(d), {"Content-Type": "text/plain", "X-Forwarded-For": ip})

    # ---- coletor ----
    def test_coletor_aceita_rejeita_e_limita(self):
        ok = {"tipo": "sintonia", "canal": "musica", "plataforma": "site", "idioma": "pt-BR"}
        self.assertEqual(self.evento(ok, "1.1.1.1")[0].status, 204)
        self.assertEqual(self.evento(dict(ok, canal="x"), "1.1.1.2")[0].status, 400)
        self.assertEqual(self.evento(dict(ok, ip="1.2.3.4"), "1.1.1.2")[0].status, 400)
        self.assertEqual(self.req(self.col, "POST", "/api/evento", "x" * 600, {"X-Forwarded-For": "1.1.1.3"})[0].status, 413)
        st = [self.evento(ok, "9.9.9.9")[0].status for _ in range(6)]
        self.assertEqual(st[-1], 429)
        self.assertEqual(self.req(self.col, "GET", "/agora")[0].status, 404)  # painel não existe no coletor

    # ---- painel ----
    def entrar(self):
        r, html = self.req(self.pai, "GET", "/login")
        pre = re.search(r'name="csrf" value="([^"]+)"', html).group(1)
        ck = r.getheader("Set-Cookie").split(";")[0]
        r, _ = self.req(self.pai, "POST", "/login", urlencode({"csrf": pre, "usuario": "admin", "senha": SENHA}),
                        {"Content-Type": "application/x-www-form-urlencoded", "Cookie": ck, "X-Forwarded-For": "5.5.5.5"})
        return r

    def test_status_publico_e_video(self):
        ev = {"tipo": "erro_player", "canal": "musica", "plataforma": "site", "idioma": "pt-BR", "codigo": 150,
              "video": "abcdefghijk"}
        c = http.client.HTTPConnection(*self.col.server_address)
        c.request("POST", "/api/evento", json.dumps(ev), {"Content-Type": "text/plain", "X-Forwarded-For": "7.7.7.7"})
        self.assertEqual(c.getresponse().status, 204)
        c.request("POST", "/api/evento", json.dumps({**ev, "video": "outrovideo1"}), {"Content-Type": "text/plain", "X-Forwarded-For": "7.7.7.7"})
        self.assertEqual(c.getresponse().status, 400)
        c.request("GET", "/api/status-publico")
        r = c.getresponse()
        self.assertEqual(r.status, 200)
        self.assertIn("max-age=300", r.getheader("Cache-Control"))
        d = json.loads(r.read())
        self.assertEqual(set(d), {"geradoEm", "janelaHoras", "erros24h"})
        self.assertGreaterEqual(d["erros24h"]["musica"], 1)
        self.assertNotIn("abcdefghijk", json.dumps(d))  # público: nada por vídeo
        c.close()

    def test_sem_login_redireciona(self):
        r, _ = self.req(self.pai, "GET", "/agora")
        self.assertEqual((r.status, r.getheader("Location")), (303, "/login"))

    def test_login_cookie_seguro_e_paginas(self):
        r = self.entrar()
        self.assertEqual(r.status, 303)
        ck = r.getheader("Set-Cookie")
        for flag in ("HttpOnly", "Secure", "SameSite=Strict", "__Host-sp_sessao="):
            self.assertIn(flag, ck)
        sess = ck.split(";")[0]
        for p in PAGINAS:
            r, html = self.req(self.pai, "GET", "/" + p.slug, headers={"Cookie": sess})
            self.assertEqual(r.status, 200, p.slug)
            self.assertIn("default-src 'none'", r.getheader("Content-Security-Policy"))
            self.assertEqual(r.getheader("X-Frame-Options"), "DENY")
            self.assertNotIn("style=", html)
            self.assertNotIn("<script", html)

    def test_login_sem_csrf_ou_senha_errada_falha(self):
        r, _ = self.req(self.pai, "POST", "/login", urlencode({"usuario": "admin", "senha": SENHA}),
                        {"Content-Type": "application/x-www-form-urlencoded"})
        self.assertEqual(r.status, 400)
        r, html = self.req(self.pai, "GET", "/login")
        pre = re.search(r'name="csrf" value="([^"]+)"', html).group(1)
        r, _ = self.req(self.pai, "POST", "/login", urlencode({"csrf": pre, "usuario": "admin", "senha": "x"}),
                        {"Content-Type": "application/x-www-form-urlencoded", "Cookie": f"__Host-sp_pre={pre}", "X-Forwarded-For": "7.7.7.7"})
        self.assertEqual(r.status, 401)

    def test_post_exige_csrf_e_sair_encerra(self):
        sess = self.entrar().getheader("Set-Cookie").split(";")[0]
        r, _ = self.req(self.pai, "POST", "/sair", "csrf=errado", {"Cookie": sess, "Content-Type": "application/x-www-form-urlencoded"})
        self.assertEqual(r.status, 403)
        _, html = self.req(self.pai, "GET", "/agora", headers={"Cookie": sess})
        csrf = re.search(r'name="csrf" value="([^"]+)"', html).group(1)
        r, _ = self.req(self.pai, "POST", "/sair", "csrf=" + csrf, {"Cookie": sess, "Content-Type": "application/x-www-form-urlencoded"})
        self.assertEqual(r.status, 303)
        self.assertEqual(self.req(self.pai, "GET", "/agora", headers={"Cookie": sess})[0].status, 303)

    def test_pagina_extensivel_com_post(self):
        estado = {}
        registrar_pagina("teste-ext", "Extensão", lambda ctx, q: "<p>ext</p>", lambda ctx, f: estado.update(f))
        try:
            sess = self.entrar().getheader("Set-Cookie").split(";")[0]
            _, html = self.req(self.pai, "GET", "/teste-ext", headers={"Cookie": sess})
            self.assertIn("Extensão", html)
            csrf = re.search(r'name="csrf" value="([^"]+)"', html).group(1)
            r, _ = self.req(self.pai, "POST", "/teste-ext", f"csrf={csrf}&ligado=1",
                            {"Cookie": sess, "Content-Type": "application/x-www-form-urlencoded"})
            self.assertEqual(r.status, 303)
            self.assertEqual(estado.get("ligado"), "1")
        finally:
            PAGINAS[:] = [p for p in PAGINAS if p.slug != "teste-ext"]

    # ---- anúncios ----
    def test_api_anuncios_publica_padrao_desligado_com_cache_curto(self):
        r, corpo = self.req(self.col, "GET", "/api/anuncios")
        self.assertEqual(r.status, 200)
        self.assertEqual(r.getheader("Cache-Control"), "public, max-age=60")
        d = json.loads(corpo)
        self.assertFalse(d["ligado"])
        self.assertEqual(self.req(self.pai, "GET", "/api/anuncios")[0].status, 303)  # painel não serve a API

    def test_post_anuncios_valida_publica_e_loga(self):
        sess = self.entrar().getheader("Set-Cookie").split(";")[0]
        _, html = self.req(self.pai, "GET", "/anuncios", headers={"Cookie": sess})
        self.assertIn("Desligado", html)
        csrf = re.search(r'name="csrf" value="([^"]+)"', html).group(1)
        h = {"Cookie": sess, "Content-Type": "application/x-www-form-urlencoded"}
        ruim = urlencode({"csrf": csrf, "ligado": "1", "adsense_ligada": "1", "adsense_client": "pub-errado"})
        r, html = self.req(self.pai, "POST", "/anuncios", ruim, h)
        self.assertEqual(r.status, 400)
        self.assertIn("Nada foi publicado", html)
        self.assertIn('value="pub-errado"', html)  # mantém o que foi digitado
        self.assertFalse(json.loads(self.req(self.col, "GET", "/api/anuncios")[1])["ligado"])
        bom = urlencode({"csrf": csrf, "ligado": "1", "amazon_ligada": "1", "amazon_tag": "sintoniza-20", "espaco_guia": "amazon"})
        r, _ = self.req(self.pai, "POST", "/anuncios", bom, h)
        self.assertEqual((r.status, r.getheader("Location")), (303, "/anuncios?salvo=1"))
        d = json.loads(self.req(self.col, "GET", "/api/anuncios")[1])
        self.assertTrue(d["ligado"])
        self.assertEqual(d["espacos"]["guia"], "amazon")
        _, html = self.req(self.pai, "GET", "/anuncios?salvo=1", headers={"Cookie": sess})
        self.assertIn("Alterações publicadas", html)
        self.assertIn("amazon.tag", html)  # histórico
        r, _ = self.req(self.pai, "POST", "/anuncios", bom.replace(csrf, "x"), h)
        self.assertEqual(r.status, 403)
        # volta ao padrão para não afetar outros testes
        self.req(self.pai, "POST", "/anuncios", urlencode({"csrf": csrf}), h)


if __name__ == "__main__":
    unittest.main()
