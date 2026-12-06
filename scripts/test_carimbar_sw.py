import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import carimbar_sw as c

RAIZ = Path(__file__).resolve().parent.parent


class CarimboTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        self.repo, self.dest = self.tmp / 'repo', self.tmp / 'dest'
        for d in (self.repo, self.dest):
            (d / 'js' / 'recursos').mkdir(parents=True)
            (d / 'css').mkdir()
            (d / 'data').mkdir()
            (d / 'index.html').write_text('<html>A</html>')
            (d / 'js' / 'app.js').write_text('A')
            (d / 'js' / 'recursos' / 'z.js').write_text('z')
            (d / 'css' / 'app.css').write_text('a{}')
            (d / 'data' / 'grade.json').write_text('{"v":1}')
        shutil.copy(RAIZ / 'sw.js', self.repo / 'sw.js')

    def rodar(self):
        c.main(['--destino', str(self.dest), '--repo', str(self.repo)])
        sw = (self.dest / 'sw.js').read_text()
        return sw, c.RE_VERSAO.search(sw).group(0)

    def test_casca_gerada_inclui_subpastas_e_exclui_dados(self):
        casca = c.listar_casca(self.dest)
        self.assertEqual(casca, ['./', 'css/app.css', 'index.html', 'js/app.js', 'js/recursos/z.js'])

    def test_carimbo_vai_ao_destino_e_nao_ao_repo(self):
        modelo = (self.repo / 'sw.js').read_text()
        sw, versao = self.rodar()
        self.assertIn('sintoniza-semgit-', versao)
        self.assertIn('"js/recursos/z.js"', sw)
        self.assertNotIn('sintoniza-dev', sw)
        self.assertEqual((self.repo / 'sw.js').read_text(), modelo)

    def test_publicacao_so_de_grade_nao_muda_sw(self):
        sw1, _ = self.rodar()
        (self.dest / 'data' / 'grade.json').write_text('{"v":2}')
        sw2, _ = self.rodar()
        self.assertEqual(sw1, sw2)

    def test_mudanca_de_codigo_gera_versao_nova(self):
        _, v1 = self.rodar()
        (self.dest / 'js' / 'app.js').write_text('B')
        _, v2 = self.rodar()
        self.assertNotEqual(v1, v2)

    def test_arquivo_novo_entra_na_casca_e_muda_versao(self):
        sw1, v1 = self.rodar()
        (self.dest / 'css' / 'novo.css').write_text('b{}')
        sw2, v2 = self.rodar()
        self.assertNotEqual(v1, v2)
        self.assertIn('"css/novo.css"', sw2)

    def test_sem_marcadores_falha(self):
        with self.assertRaises(ValueError):
            c.carimbar('const VERSAO = "x";', 'v', ['./'])

    def test_commit_da_casca_ignora_commits_so_de_dados(self):
        g = ['git', '-C', str(self.repo), '-c', 'user.email=t@t', '-c', 'user.name=t']
        subprocess.run(g + ['init', '-q'], check=True)
        subprocess.run(g + ['add', '-A'], check=True)
        subprocess.run(g + ['commit', '-qm', 'a'], check=True)
        h1 = c.commit_da_casca(self.repo)
        (self.repo / 'data' / 'grade.json').write_text('{"v":9}')
        subprocess.run(g + ['commit', '-qam', 'grade'], check=True)
        self.assertEqual(c.commit_da_casca(self.repo), h1)
        (self.repo / 'js' / 'app.js').write_text('C')
        subprocess.run(g + ['commit', '-qam', 'js'], check=True)
        self.assertNotEqual(c.commit_da_casca(self.repo), h1)


class PublicarTest(unittest.TestCase):
    """deploy/publicar.sh apontando para pastas temporárias (monitor falha sem API key: publica a grade boa)."""

    def test_publicar_carimba_sw_no_destino(self):
        tmp = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, tmp)
        env = dict(os.environ, SINTONIZA_REPO=str(RAIZ), SINTONIZA_DESTINO=str(tmp / 'www'), SINTONIZA_ESTADO=str(tmp / 'estado'),
                   SINTONIZA_ENV=str(tmp / 'nada.env'), SINTONIZA_DONO=f'{os.getuid()}:{os.getgid()}', YOUTUBE_API_KEY='')
        subprocess.run(['bash', str(RAIZ / 'deploy' / 'publicar.sh'), 'monitor'], env=env, capture_output=True, timeout=300)
        sw = (tmp / 'www' / 'sw.js').read_text()
        self.assertNotIn("'sintoniza-dev'", sw)
        self.assertRegex(sw, r'const VERSAO = "sintoniza-[0-9a-f]+-[0-9a-f]{10}"')
        # build de produção (scripts/build.mjs): a casca lista os bundles com hash, não os módulos soltos
        self.assertRegex(sw, r'"js/app-[A-Z0-9]{8}\.js"')
        self.assertRegex(sw, r'"css/recursos/foco-lembretes-[0-9a-f]{10}\.css"')
        self.assertNotIn('"js/recursos/zapping.js"', sw)
        self.assertIn("'sintoniza-dev'", (RAIZ / 'sw.js').read_text())


if __name__ == '__main__':
    unittest.main()
