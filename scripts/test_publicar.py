import json
import os
import shutil
import subprocess
import tempfile
import unittest

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SCRIPT = os.path.join(RAIZ, "deploy", "publicar.sh")


@unittest.skipUnless(shutil.which("rsync") and shutil.which("flock"), "requer rsync e flock")
class Publicar(unittest.TestCase):
    """publicar.sh monitor com pastas temporárias (sem chave: o monitor falha e publica a grade do ESTADO)."""

    def rodar(self, d):
        env = dict(os.environ, SINTONIZA_REPO=RAIZ, SINTONIZA_DESTINO=os.path.join(d, "www"),
                   SINTONIZA_ESTADO=os.path.join(d, "estado"), SINTONIZA_ENV=os.path.join(d, "nada"),
                   SINTONIZA_DONO=f"{os.getuid()}:{os.getgid()}", YOUTUBE_API_KEY="")
        subprocess.run(["bash", SCRIPT, "monitor"], env=env, capture_output=True, text=True)
        return json.load(open(os.path.join(d, "www", "data", "grade.json"), encoding="utf-8"))

    def test_adota_grade_do_repo_quando_entradas_mudam_e_depois_mantem_a_do_estado(self):
        repo = json.load(open(os.path.join(RAIZ, "data", "grade.json"), encoding="utf-8"))
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "estado"))
            velha = dict(repo, canais=repo["canais"][:1], validadoEm="2000-01-01")
            caminho = os.path.join(d, "estado", "grade.json")
            with open(caminho, "w", encoding="utf-8") as f:
                json.dump(velha, f)
            self.assertEqual(len(self.rodar(d)["canais"]), len(repo["canais"]))  # sem hash: adota
            # mesmas entradas e ESTADO mais novo: mantém a do ESTADO
            with open(caminho, "w", encoding="utf-8") as f:
                json.dump(dict(velha, validadoEm="2999-01-01"), f)
            self.assertEqual(len(self.rodar(d)["canais"]), 1)
            # hash diferente (ex.: merge mudou fontes/moderação): adota de novo
            with open(os.path.join(d, "estado", ".entradas.sha256"), "w") as f:
                f.write("outro\n")
            self.assertEqual(len(self.rodar(d)["canais"]), len(repo["canais"]))
            # grade do repo mais nova que a do ESTADO: adota
            with open(caminho, "w", encoding="utf-8") as f:
                json.dump(velha, f)
            self.assertEqual(len(self.rodar(d)["canais"]), len(repo["canais"]))

    def test_publica_so_o_site(self):
        with tempfile.TemporaryDirectory() as d:
            self.rodar(d)
            www = set(os.listdir(os.path.join(d, "www")))
            for fora in ("app", "app-assets", "android-plugins", "package.json", "package-lock.json", "README.md",
                         "_headers", "docs", "tests", "scripts", "deploy", "node_modules", ".git", ".github", ".gitignore"):
                self.assertNotIn(fora, www)
            for dentro in ("index.html", "js", "css", "img", "i18n", "fonts", "config.json", "manifest.webmanifest",
                           "sw.js", "data", "saude.html"):
                self.assertIn(dentro, www)
            self.assertFalse(any(n.startswith(".env") for n in www))
            # build de produção: bundles com hash e licença, sem fontes soltas nem source maps
            js = os.listdir(os.path.join(d, "www", "js"))
            self.assertNotIn("app.js", js)
            app = [n for n in js if n.startswith("app-") and n.endswith(".js")]
            self.assertEqual(len(app), 1, js)
            with open(os.path.join(d, "www", "js", app[0]), encoding="utf-8") as f:
                self.assertIn("CGRFARINA SERVIÇOS", f.read(300))
            with open(os.path.join(d, "www", "index.html"), encoding="utf-8") as f:
                self.assertIn(f'src="js/{app[0]}"', f.read())
            for raiz, _, arqs in os.walk(os.path.join(d, "www")):
                self.assertFalse([a for a in arqs if a.endswith(".map")], raiz)
            self.assertIn("LICENSE", www)

    def test_grade_publicada_tem_marca(self):
        with tempfile.TemporaryDirectory() as d:
            g = self.rodar(d)
            self.assertTrue(g["marca"].startswith("sntz-7f3a9c2e-cgrf:"))
            self.assertIn("CGRFARINA", g["licenca"])

    @unittest.skipUnless(os.path.exists("/usr/local/bin/node"), "requer /usr/local/bin/node (como no servidor)")
    def test_gera_paginas_de_compartilhar_e_metas_absolutas_da_home(self):
        with tempfile.TemporaryDirectory() as d:
            grade = self.rodar(d)
            www = os.path.join(d, "www")
            for c in grade["canais"]:
                with open(os.path.join(www, "c", c["id"], "index.html"), encoding="utf-8") as f:
                    self.assertIn(f'/img/og/{c["id"]}.jpg"', f.read())
            with open(os.path.join(www, "index.html"), encoding="utf-8") as f:
                self.assertIn('property="og:image" content="https://', f.read())
            self.rodar(d)  # 2ª publicação: o --delete do rsync não apaga /c (rsync-excluir.txt)
            self.assertTrue(os.path.exists(os.path.join(www, "c", grade["canais"][0]["id"], "index.html")))

    @unittest.skipUnless(os.path.exists("/usr/local/bin/node"), "requer /usr/local/bin/node (como no servidor)")
    def test_gera_paginas_por_programa_pt_e_es_e_remove_antigas(self):
        with tempfile.TemporaryDirectory() as d:
            grade = self.rodar(d)
            www = os.path.join(d, "www")
            vids = {e["videoId"] for c in grade["canais"] for e in c.get("episodios", []) if e.get("embeddable") is not False and e.get("duracao", 0) > 0}
            geradas = set(os.listdir(os.path.join(www, "p")))
            self.assertTrue(geradas and geradas <= vids, "só programas da grade atual")
            v = sorted(geradas)[0]
            with open(os.path.join(www, "p", v, "index.html"), encoding="utf-8") as f:
                html = f.read()
            self.assertIn(f'href="https://', html)
            self.assertIn(f"/p/{v}/", html)
            self.assertNotIn('src="/js/programa.js"', html, "usa o JS com hash do build")
            self.assertTrue(os.listdir(os.path.join(www, "es", "p")))
            velha = os.path.join(www, "p", "VELHOVELHO1")
            os.makedirs(velha)
            self.rodar(d)  # 2ª publicação: /p sobrevive ao --delete e a página antiga sai
            self.assertFalse(os.path.exists(velha))
            self.assertEqual(set(os.listdir(os.path.join(www, "p"))), geradas)

    def test_publica_tambem_a_grade_es_com_adocao_independente(self):
        repo_es = json.load(open(os.path.join(RAIZ, "data", "grade-es.json"), encoding="utf-8"))
        with tempfile.TemporaryDirectory() as d:
            self.rodar(d)
            www = os.path.join(d, "www", "data")
            publicada = json.load(open(os.path.join(www, "grade-es.json"), encoding="utf-8"))
            self.assertEqual([c["id"] for c in publicada["canais"]], [c["id"] for c in repo_es["canais"]])
            self.assertTrue(os.path.exists(os.path.join(d, "estado", "grade-es.json")))
            self.assertTrue(os.path.exists(os.path.join(d, "estado", ".entradas-es.sha256")))
            # ESTADO ES mais novo e mesmas entradas: mantém a do ESTADO, sem mexer na PT
            caminho = os.path.join(d, "estado", "grade-es.json")
            with open(caminho, "w", encoding="utf-8") as f:
                json.dump(dict(repo_es, canais=repo_es["canais"][:2], validadoEm="2999-01-01"), f)
            pt = self.rodar(d)
            self.assertEqual(len(json.load(open(os.path.join(www, "grade-es.json"), encoding="utf-8"))["canais"]), 2)
            self.assertGreater(len(pt["canais"]), 2)

    @unittest.skipUnless(os.path.exists("/usr/local/bin/node"), "requer /usr/local/bin/node (como no servidor)")
    def test_gera_paginas_es_em_es_c_e_previa_da_home_es(self):
        with tempfile.TemporaryDirectory() as d:
            self.rodar(d)
            www = os.path.join(d, "www")
            es = json.load(open(os.path.join(www, "data", "grade-es.json"), encoding="utf-8"))
            for c in es["canais"]:
                with open(os.path.join(www, "es", "c", c["id"], "index.html"), encoding="utf-8") as f:
                    h = f.read()
                self.assertIn('<html lang="es">', h)
                self.assertIn(f"lang=es&amp;canal={c['id']}", h)
            with open(os.path.join(www, "es", "index.html"), encoding="utf-8") as f:
                self.assertIn('og:locale" content="es_419"', f.read())
            self.rodar(d)  # o --delete do rsync não apaga /es
            self.assertTrue(os.path.exists(os.path.join(www, "es", "c", es["canais"][0]["id"], "index.html")))

    def test_modo_site_publica_sem_monitor_e_sem_api(self):
        """deploy/publicar.sh site: 0 chamadas à YouTube Data API. Um python3 falso no PATH registra cada script
        chamado; a chave vem preenchida e a rede para a API vai para um proxy morto, e mesmo assim publica."""
        repo = json.load(open(os.path.join(RAIZ, "data", "grade.json"), encoding="utf-8"))
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "estado")); os.makedirs(os.path.join(d, "bin"))
            log = os.path.join(d, "chamadas.log")
            real = shutil.which("python3")
            falso = os.path.join(d, "bin", "python3")
            with open(falso, "w") as f:
                f.write(f'#!/bin/sh\necho "$@" >> "{log}"\nexec "{real}" "$@"\n')
            os.chmod(falso, 0o755)
            status = os.path.join(d, "estado", "status.json")
            with open(status, "w") as f:
                f.write('{"marca": "intocado"}')
            env = dict(os.environ, SINTONIZA_REPO=RAIZ, SINTONIZA_DESTINO=os.path.join(d, "www"),
                       SINTONIZA_ESTADO=os.path.join(d, "estado"), SINTONIZA_ENV=os.path.join(d, "nada"),
                       SINTONIZA_DONO=f"{os.getuid()}:{os.getgid()}", YOUTUBE_API_KEY="chave-que-nao-pode-ser-usada",
                       HTTPS_PROXY="http://127.0.0.1:9", HTTP_PROXY="http://127.0.0.1:9",
                       PATH=os.path.join(d, "bin") + os.pathsep + os.environ["PATH"])
            r = subprocess.run(["bash", SCRIPT, "site"], env=env, capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("publicado em", r.stdout)
            chamadas = open(log).read()
            self.assertNotIn("monitorar.py", chamadas)
            self.assertIn("carimbar_sw.py", chamadas)  # o PATH falso foi de fato usado
            self.assertEqual(open(status).read(), '{"marca": "intocado"}')  # status não foi refeito pelo monitor
            www = os.path.join(d, "www")
            g = json.load(open(os.path.join(www, "data", "grade.json"), encoding="utf-8"))
            self.assertEqual(len(g["canais"]), len(repo["canais"]))
            self.assertTrue(os.path.isfile(os.path.join(www, "index.html")))
            self.assertTrue(os.path.isdir(os.path.join(www, "c")))
            self.assertTrue(os.path.isdir(os.path.join(www, "es", "c")))

    def test_modo_invalido(self):
        r = subprocess.run(["bash", SCRIPT, "nada"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2)
        self.assertIn("site", r.stderr)


if __name__ == "__main__":
    unittest.main()
