import json
import os
import tempfile
import unittest

from marcar_grade import MARCA, TITULAR, marcar


class MarcarGrade(unittest.TestCase):
    def test_acrescenta_licenca_e_marca_sem_mexer_nos_canais(self):
        g = {"epoca": "2025-01-01T00:00:00Z", "canais": [{"id": "dev", "numero": 200}]}
        m = marcar(g)
        self.assertEqual(m["canais"], g["canais"])
        self.assertIn(TITULAR, m["licenca"])
        self.assertIn("Todos os direitos reservados", m["licenca"])
        self.assertTrue(m["marca"].startswith(MARCA + ":"))
        self.assertNotIn("marca", g, "não altera o original")

    def test_marca_estavel_para_a_mesma_grade_e_diferente_para_outra(self):
        g = {"canais": [{"id": "a"}]}
        self.assertEqual(marcar(g)["marca"], marcar(json.loads(json.dumps(g)))["marca"])
        self.assertNotEqual(marcar(g)["marca"], marcar({"canais": [{"id": "b"}]})["marca"])
        self.assertEqual(marcar(marcar(g))["marca"], marcar(g)["marca"], "idempotente")

    def test_mesma_marca_que_o_build_js(self):
        raiz = os.path.join(os.path.dirname(__file__), "..")
        build = open(os.path.join(raiz, "scripts", "build.mjs"), encoding="utf-8").read()
        self.assertIn(f"export const MARCA = '{MARCA}'", build)

    def test_cli_arquivo(self):
        from marcar_grade import main
        with tempfile.TemporaryDirectory() as d:
            ent, sai = os.path.join(d, "g.json"), os.path.join(d, "s.json")
            json.dump({"canais": []}, open(ent, "w"))
            self.assertEqual(main([ent, sai]), 0)
            self.assertIn("marca", json.load(open(sai)))


if __name__ == "__main__":
    unittest.main()
