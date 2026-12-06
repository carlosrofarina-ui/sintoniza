import json
import os
import stat
import tempfile
import unittest

from painel.anuncios import Armazem, PADRAO, validar_form, publico

SNIPPETS = [{"id": "parceiro", "nome": "Parceiro X", "src": "https://ads.parceiro.example/tag.js",
             "csp": {"script-src": ["https://ads.parceiro.example"]}}]
CLIENT = "ca-pub-1234567890123456"


def form(**kw):
    base = {"ligado": "1",
            "adsense_ligada": "1", "adsense_client": CLIENT, "adsense_slot_player": "1234567890", "adsense_slot_guia": "",
            "adsense_cmp": "",
            "amazon_ligada": "", "amazon_tag": "", "amazon_onelink": "",
            "admob_ligada": "", "admob_app_id": "", "admob_banner": "",
            "outra_ligada": "", "outra_snippet": "",
            "espaco_player": "adsense", "espaco_guia": ""}
    base.update(kw)
    return base


class Validacao(unittest.TestCase):
    def test_padrao_tudo_desligado(self):
        self.assertFalse(PADRAO["ligado"])
        self.assertTrue(all(not r["ligada"] for r in PADRAO["redes"].values()))
        self.assertTrue(all(v == "" for v in PADRAO["espacos"].values()))

    def test_form_valido(self):
        cfg, erros = validar_form(form(), SNIPPETS)
        self.assertEqual(erros, [])
        self.assertTrue(cfg["ligado"])
        self.assertEqual(cfg["redes"]["adsense"]["client"], CLIENT)
        self.assertEqual(cfg["espacos"], {"player": "adsense", "guia": ""})

    def test_formatos_de_id(self):
        casos = [dict(adsense_client="pub-123"), dict(adsense_client="ca-pub-12345"),
                 dict(adsense_slot_player="abc"),
                 dict(amazon_ligada="1", amazon_tag="tag com espaço-20"),
                 dict(amazon_ligada="1", amazon_tag=""),
                 dict(admob_ligada="1", admob_app_id="ca-app-pub-1234567890123456/1234567890", admob_banner="ca-app-pub-1234567890123456/1234567890"),
                 dict(admob_ligada="1", admob_app_id="ca-app-pub-1234567890123456~1234567890", admob_banner="x"),
                 dict(outra_ligada="1", outra_snippet="<script>alert(1)</script>"),
                 dict(outra_ligada="1", outra_snippet="nao-aprovado")]
        for c in casos:
            _, erros = validar_form(form(**c), SNIPPETS)
            self.assertTrue(erros, c)

    def test_espaco_exige_rede_ligada_e_slot(self):
        _, erros = validar_form(form(espaco_guia="amazon"), SNIPPETS)
        self.assertTrue(any("Amazon" in e for e in erros))
        _, erros = validar_form(form(espaco_guia="adsense"), SNIPPETS)  # sem slot do guia
        self.assertTrue(erros)
        _, erros = validar_form(form(espaco_player="admob"), SNIPPETS)  # AdMob é só app
        self.assertTrue(erros)
        _, erros = validar_form(form(espaco_player="inventado"), SNIPPETS)
        self.assertTrue(erros)

    def test_campos_validos_das_outras_redes(self):
        cfg, erros = validar_form(form(amazon_ligada="1", amazon_tag="sintoniza-20", amazon_onelink="1",
                                       admob_ligada="1", admob_app_id="ca-app-pub-1234567890123456~1234567890",
                                       admob_banner="ca-app-pub-1234567890123456/1234567890",
                                       outra_ligada="1", outra_snippet="parceiro", espaco_guia="amazon"), SNIPPETS)
        self.assertEqual(erros, [])
        self.assertTrue(cfg["redes"]["amazon"]["onelink"])
        self.assertEqual(cfg["espacos"]["guia"], "amazon")


class Publicacao(unittest.TestCase):
    def test_publico_resolve_snippet_e_so_campos_publicos(self):
        cfg, _ = validar_form(form(outra_ligada="1", outra_snippet="parceiro", espaco_guia="outra"), SNIPPETS)
        p = publico(cfg, SNIPPETS)
        self.assertEqual(p["redes"]["outra"]["src"], "https://ads.parceiro.example/tag.js")
        self.assertNotIn("csp", json.dumps(p))
        self.assertEqual(set(p), {"ligado", "redes", "espacos", "versao"})


class Persistencia(unittest.TestCase):
    def test_grava_le_e_registra_log(self):
        with tempfile.TemporaryDirectory() as d:
            arq, log = os.path.join(d, "anuncios.json"), os.path.join(d, "anuncios-log.jsonl")
            a = Armazem(arq, log, SNIPPETS)
            self.assertEqual(a.atual(), PADRAO)  # sem arquivo: tudo desligado
            cfg, _ = validar_form(form(), SNIPPETS)
            mudancas = a.salvar(cfg, "admin", agora=1_800_000_000)
            self.assertIn({"campo": "ligado", "de": False, "para": True}, mudancas)
            self.assertEqual(Armazem(arq, log, SNIPPETS).atual()["redes"]["adsense"]["client"], CLIENT)
            linhas = [json.loads(x) for x in open(log)]
            self.assertEqual(linhas[0]["quem"], "admin")
            self.assertTrue(linhas[0]["quando"].startswith("2027-01-15T"))
            self.assertEqual(a.historico()[0]["quem"], "admin")
            self.assertEqual(a.salvar(cfg, "admin"), [])  # nada mudou: não loga
            self.assertEqual(len(open(log).readlines()), 1)
            self.assertEqual(stat.S_IMODE(os.stat(arq).st_mode), 0o640)

    def test_arquivo_corrompido_vira_desligado(self):
        with tempfile.TemporaryDirectory() as d:
            arq = os.path.join(d, "anuncios.json")
            open(arq, "w").write("{lixo")
            self.assertFalse(Armazem(arq, os.path.join(d, "l"), SNIPPETS).atual()["ligado"])


if __name__ == "__main__":
    unittest.main()


class CspFonteUnica(unittest.TestCase):
    def test_meta_do_index_cobre_todas_as_redes_aprovadas(self):
        import re
        from painel.anuncios import CSP_REDES, carregar_snippets
        raiz = os.path.join(os.path.dirname(__file__), "..")
        html = open(os.path.join(raiz, "index.html"), encoding="utf-8").read()
        meta = re.search(r'Content-Security-Policy" content="([^"]+)"', html).group(1)
        dirs = {d.split()[0]: d.split()[1:] for d in (x.strip() for x in meta.split(";")) if d}
        blocos = list(CSP_REDES.values()) + [s.get("csp", {}) for s in carregar_snippets(
            os.path.join(raiz, "scripts", "painel", "snippets-aprovados.json"))]
        for b in blocos:
            for k, origens in b.items():
                for o in origens:
                    self.assertIn(o, dirs.get(k, []), f"{k} {o}")
        self.assertNotIn("'unsafe-inline'", meta)

    def test_csp_necessaria_so_do_que_esta_ligado(self):
        from painel.anuncios import csp_necessaria
        self.assertEqual(csp_necessaria(PADRAO, SNIPPETS), {})
        cfg, _ = validar_form(form(amazon_ligada="1", amazon_tag="sintoniza-20", amazon_onelink="1"), SNIPPETS)
        c = csp_necessaria(cfg, SNIPPETS)
        self.assertIn("https://pagead2.googlesyndication.com", c["script-src"])
        self.assertIn("https://z-na.amazon-adsystem.com", c["script-src"])
        self.assertNotIn("https://fundingchoicesmessages.google.com", c["script-src"])
