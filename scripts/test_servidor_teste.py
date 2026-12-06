"""servidor-teste.py: rotas de backend como em produção; arquivo que falta no dist continua 404."""
import importlib.util, json, os, tempfile, threading, unittest, urllib.error, urllib.request
from functools import partial
import http.server

_spec = importlib.util.spec_from_file_location("servidor_teste", os.path.join(os.path.dirname(__file__), "servidor-teste.py"))
st = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(st)


class TestServidorTeste(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        open(os.path.join(cls.dir.name, "index.html"), "w").write("<!doctype html>ok")
        cls.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), partial(st.Manipulador, directory=cls.dir.name))
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.srv.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown(); cls.dir.cleanup()

    def get(self, p):
        with urllib.request.urlopen(self.base + p) as r:
            return r.status, r.read()

    def test_api_e_status_como_producao(self):
        self.assertEqual(json.loads(self.get("/api/anuncios")[1])["ligado"], False)
        self.assertIn("erros24h", json.loads(self.get("/api/status-publico")[1]))
        self.assertIn("canais", json.loads(self.get("/data/status.json")[1]))
        self.assertIn("canais", json.loads(self.get("/data/status-es.json")[1]))
        req = urllib.request.Request(self.base + "/api/evento", data=b"{}", method="POST")
        with urllib.request.urlopen(req) as r:
            self.assertEqual(r.status, 204)

    def test_estatico_e_404_real(self):
        self.assertEqual(self.get("/index.html")[0], 200)
        with self.assertRaises(urllib.error.HTTPError) as e:
            self.get("/js/nao-existe.js")
        self.assertEqual(e.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
