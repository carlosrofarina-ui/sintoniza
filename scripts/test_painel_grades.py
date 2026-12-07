"""Item 37: o coletor/painel aceita canais de várias grades (PT + ES), via SINTONIZA_GRADES (lista com ':')."""
import json
import os
import tempfile
import unittest

from painel.coletor import validar, EventoInvalido
from painel.servico import Canais, caminhos_grades


class GradesMultiplas(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.TemporaryDirectory()
        self.pt = os.path.join(self.d.name, "grade.json")
        self.es = os.path.join(self.d.name, "grade-es.json")
        json.dump({"canais": [{"id": "kids", "numero": 100, "nome": "Turminha"}]}, open(self.pt, "w"))
        json.dump({"canais": [{"id": "futbol-es", "numero": 700, "nome": "Fútbol"}]}, open(self.es, "w"))

    def tearDown(self):
        self.d.cleanup()

    def test_aceita_ids_das_duas_grades_e_nomeia_os_canais_es(self):
        c = Canais(f"{self.pt}:{self.es}")
        self.assertEqual(c.ids(), {"kids", "futbol-es"})
        self.assertEqual(c.nome("futbol-es"), "700 Fútbol")
        ev = validar(json.dumps({"tipo": "sintonia", "canal": "futbol-es", "plataforma": "site", "idioma": "es"}), c.ids())
        self.assertEqual(ev["canal"], "futbol-es")
        with self.assertRaises(EventoInvalido):
            validar(json.dumps({"tipo": "sintonia", "canal": "nao-existe", "plataforma": "site", "idioma": "es"}), c.ids())

    def test_grade_ausente_nao_derruba_as_outras(self):
        c = Canais(f"{self.pt}:{os.path.join(self.d.name, 'sumiu.json')}")
        self.assertEqual(c.ids(), {"kids"})

    def test_caminhos_por_variavel_com_compatibilidade(self):
        self.assertEqual(caminhos_grades({"SINTONIZA_GRADES": "/a/g.json:/a/g-es.json"}), "/a/g.json:/a/g-es.json")
        self.assertEqual(caminhos_grades({"SINTONIZA_GRADE": "/x/grade.json"}), "/x/grade.json")
        self.assertEqual(caminhos_grades({}), "/var/www/sintoniza/data/grade.json:/var/www/sintoniza/data/grade-es.json:/var/www/sintoniza/data/grade-en.json")


if __name__ == "__main__":
    unittest.main()
