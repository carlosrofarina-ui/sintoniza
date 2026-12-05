import json
import os
import tempfile
import unittest
from unittest import mock

import montar_grade as mg


def resposta_api(itens):
    return {"items": itens}


def item(vid, dur="PT10M5S", embeddable=True, canal="UCx", titulo="T"):
    return {
        "id": vid,
        "contentDetails": {"duration": dur},
        "status": {"embeddable": embeddable, "privacyStatus": "public"},
        "snippet": {"title": titulo, "channelId": canal, "channelTitle": "Criador"},
    }


class TestDuracao(unittest.TestCase):
    def test_iso8601(self):
        self.assertEqual(mg.iso8601_para_segundos("PT1H2M3S"), 3723)
        self.assertEqual(mg.iso8601_para_segundos("PT45S"), 45)
        self.assertEqual(mg.iso8601_para_segundos("P1DT1S"), 86401)
        self.assertEqual(mg.iso8601_para_segundos("P0D"), 0)

    def test_invalida(self):
        with self.assertRaises(ValueError):
            mg.iso8601_para_segundos("10 minutos")


class TestConsulta(unittest.TestCase):
    def test_lotes_de_50_e_chave(self):
        chamadas = []

        def falso_get(url):
            chamadas.append(url)
            return resposta_api([])

        ids = [f"v{i}" for i in range(120)]
        mg.consultar_videos(ids, "CHAVE", http_get=falso_get)
        self.assertEqual(len(chamadas), 3)
        self.assertIn("key=CHAVE", chamadas[0])
        self.assertIn("part=contentDetails%2Cstatus%2Csnippet", chamadas[0])

    def test_sem_chave(self):
        with self.assertRaises(mg.ErroConfig):
            mg.chave_api({})
        self.assertEqual(mg.chave_api({"YOUTUBE_API_KEY": "k"}), "k")


class TestMontagem(unittest.TestCase):
    fontes = {
        "epoca": "2026-01-01T00:00:00Z",
        "categorias": [{"id": "tech"}],
        "canais": [{"id": "dev", "numero": 200, "nome": "Dev", "categoria": "tech",
                     "idioma": "pt", "kids": False,
                     "videos": ["ok1", "bloq", "sumiu", "ok2"]}],
    }

    def test_filtra_embeddable_e_ausentes(self):
        def falso_get(url):
            return resposta_api([item("ok1"), item("bloq", embeddable=False),
                                 item("ok2", dur="PT1H", titulo="Dois")])

        grade, relatorio = mg.montar(self.fontes, "k", http_get=falso_get)
        eps = grade["canais"][0]["episodios"]
        self.assertEqual([e["videoId"] for e in eps], ["ok1", "ok2"])
        self.assertEqual(eps[0]["duracao"], 605)
        self.assertTrue(all(e["embeddable"] and not e["revalidar"] for e in eps))
        self.assertEqual(sorted(relatorio["removidos"]), ["bloq", "sumiu"])
        self.assertEqual(grade["epoca"], "2026-01-01T00:00:00Z")

    def test_validar_grade(self):
        ok = {"versao": 1, "epoca": "2026-01-01T00:00:00Z", "categorias": [],
              "canais": [{"id": "a", "episodios": [{"videoId": "abcdefghijk", "duracao": 10}]}]}
        self.assertEqual(mg.validar_grade(ok), [])
        ruim = {"canais": [{"id": "a", "episodios": [{"videoId": "x", "duracao": 0}]}]}
        self.assertTrue(len(mg.validar_grade(ruim)) >= 2)

    def test_main_grava_arquivo(self):
        with tempfile.TemporaryDirectory() as d:
            fontes = os.path.join(d, "f.json")
            saida = os.path.join(d, "g.json")
            with open(fontes, "w") as f:
                json.dump(self.fontes, f)
            with mock.patch.object(mg, "_http_get", lambda url: resposta_api([item("ok1")])):
                cod = mg.main(["--fontes", fontes, "--saida", saida], env={"YOUTUBE_API_KEY": "k"})
            self.assertEqual(cod, 0)
            with open(saida) as f:
                self.assertEqual(len(json.load(f)["canais"][0]["episodios"]), 1)

    def test_main_sem_chave_falha(self):
        self.assertEqual(mg.main([], env={}), 2)


if __name__ == "__main__":
    unittest.main()
