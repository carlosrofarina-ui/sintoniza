import os
import subprocess
import tempfile
import unittest

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SCRIPT = os.path.join(RAIZ, "deploy", "publicar-apk.sh")

# gh falso: lista um pré-release e "baixa" APKs de mentira.
GH_FALSO = r"""#!/usr/bin/env bash
case "$1 $2" in
  "release list") echo "${TAG_FALSA}" ;;
  "release view") echo "Teste 2026.12.06-abc1234 (run 7)" ;;
  "release download")
    while [[ $# -gt 0 ]]; do [[ "$1" == -D ]] && d="$2"; shift; done
    [[ -n "${SO_LOCAL:-}" ]] && { echo apk > "$d/sintoniza-play-local.apk"; exit 0; }
    echo apk > "$d/sintoniza-play-local.apk"; echo apk > "$d/sintoniza-play-remota.apk" ;;
esac
"""


class PublicarApk(unittest.TestCase):
    def rodar(self, d, **extra):
        bin_ = os.path.join(d, "bin"); os.makedirs(bin_, exist_ok=True)
        gh = os.path.join(bin_, "gh")
        with open(gh, "w") as f:
            f.write(GH_FALSO)
        os.chmod(gh, 0o755)
        env = dict(os.environ, PATH=f"{bin_}:{os.environ['PATH']}", SINTONIZA_APK_DESTINO=os.path.join(d, "www"),
                   SINTONIZA_DONO=f"{os.getuid()}:{os.getgid()}", TAG_FALSA="teste-2026-12-06-7")
        env.update(extra)
        return subprocess.run(["bash", SCRIPT], env=env, capture_output=True, text=True)

    def test_publica_nomes_estaveis_e_index(self):
        with tempfile.TemporaryDirectory() as d:
            r = self.rodar(d)
            self.assertEqual(r.returncode, 0, r.stderr)
            www = os.path.join(d, "www")
            self.assertEqual(sorted(os.listdir(www)), ["index.html", "sintoniza-play-local.apk", "sintoniza-play-remota.apk"])
            html = open(os.path.join(www, "index.html"), encoding="utf-8").read()
            self.assertIn('lang="pt-BR"', html)
            self.assertIn("teste-2026-12-06-7", html)
            self.assertIn("2026.12.06-abc1234", html)
            self.assertNotIn("<script", html)
            self.assertNotIn("style=", html)

    def test_sem_release_falha_sem_tocar_destino(self):
        with tempfile.TemporaryDirectory() as d:
            r = self.rodar(d, TAG_FALSA="")
            self.assertNotEqual(r.returncode, 0)
            self.assertFalse(os.path.exists(os.path.join(d, "www")))

    def test_apk_faltando_falha_sem_tocar_destino(self):
        with tempfile.TemporaryDirectory() as d:
            r = self.rodar(d, SO_LOCAL="1")
            self.assertNotEqual(r.returncode, 0)
            self.assertFalse(os.path.exists(os.path.join(d, "www")))


if __name__ == "__main__":
    unittest.main()
