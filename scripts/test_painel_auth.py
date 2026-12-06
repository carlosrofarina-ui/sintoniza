import json
import os
import stat
import tempfile
import unittest

from painel.auth import (Sessoes, TentativasLogin, gerar_credenciais, hash_senha, verificar_senha, Credenciais)


class Senha(unittest.TestCase):
    def test_scrypt_verifica_e_nao_guarda_texto(self):
        h = hash_senha("correta horse")
        self.assertTrue(h.startswith("scrypt$"))
        self.assertNotIn("correta", h)
        self.assertTrue(verificar_senha("correta horse", h))
        self.assertFalse(verificar_senha("errada", h))
        self.assertNotEqual(h, hash_senha("correta horse"))  # sal aleatório

    def test_hash_malformado_nao_quebra(self):
        self.assertFalse(verificar_senha("x", "lixo"))
        self.assertFalse(verificar_senha("x", ""))

    def test_gerar_credenciais_grava_600(self):
        with tempfile.TemporaryDirectory() as d:
            senha_txt, hash_json = os.path.join(d, "senha"), os.path.join(d, "sub", "admin.json")
            senha = gerar_credenciais("admin", senha_txt, hash_json)
            self.assertGreaterEqual(len(senha), 20)
            for p in (senha_txt, hash_json):
                self.assertEqual(stat.S_IMODE(os.stat(p).st_mode), 0o600)
            self.assertIn(senha, open(senha_txt).read())
            dados = json.load(open(hash_json))
            self.assertNotIn(senha, json.dumps(dados))
            cred = Credenciais.ler(hash_json)
            self.assertTrue(cred.conferir("admin", senha))
            self.assertFalse(cred.conferir("outro", senha))
            self.assertFalse(cred.conferir("admin", senha + "x"))


class Sessao(unittest.TestCase):
    def test_cria_valida_expira_e_encerra(self):
        s = Sessoes(duracao=100)
        tok = s.criar("admin", agora=0)
        self.assertEqual(s.usuario(tok, agora=50), "admin")
        self.assertIsNone(s.usuario(tok, agora=101))
        tok2 = s.criar("admin", agora=0)
        s.encerrar(tok2)
        self.assertIsNone(s.usuario(tok2, agora=1))
        self.assertIsNone(s.usuario("inventado", agora=1))
        self.assertIsNone(s.usuario(None, agora=1))

    def test_csrf_amarrado_a_sessao(self):
        s = Sessoes()
        a, b = s.criar("admin"), s.criar("admin")
        ca = s.csrf(a)
        self.assertTrue(s.conferir_csrf(a, ca))
        self.assertFalse(s.conferir_csrf(b, ca))
        self.assertFalse(s.conferir_csrf(a, ""))
        self.assertFalse(s.conferir_csrf(None, ca))


class Tentativas(unittest.TestCase):
    def test_bloqueia_apos_5_falhas_por_15_min(self):
        t = TentativasLogin(maximo=5, janela=900)
        for _ in range(5):
            self.assertTrue(t.pode("ip", agora=0)); t.falhou("ip", agora=0)
        self.assertFalse(t.pode("ip", agora=10))
        self.assertTrue(t.pode("outro", agora=10))
        self.assertTrue(t.pode("ip", agora=901))


if __name__ == "__main__":
    unittest.main()
