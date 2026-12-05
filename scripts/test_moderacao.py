import json
import os
import tempfile
import unittest
import urllib.parse

import moderacao as md
import moderar
import montar_grade as mg
import monitorar as m
from test_monitorar import E0, EPOCA, FakeHttp, video

CFG = {
    "bloqueioVideos": [{"videoId": "BLOQ0000001", "motivo": "teste"}],
    "bloqueioPalavras": {"todos": ["porno", "filho da puta"], "kids": ["terror", "sangrento"]},
    "kids": {"exigirMadeForKids": True, "duracaoMaxMin": 60,
             "coletaneasPermitidas": {"videos": ["COLE0000001"], "fontes": [], "palavrasTitulo": ["coletânea"]}},
    "classificacao": {"padrao": "livre", "canais": {"jazz": "14"}, "fontes": {"alanzoka": "14"}},
}
KIDS = {"id": "kids", "kids": True}
ADULTO = {"id": "games", "fontes": [{"nome": "Alanzoka", "channelId": "UCx"}]}


def ep(v, titulo="ok", dur=600, mfk=True, canal="c"):
    return {"videoId": v, "titulo": titulo, "canal": canal, "channelId": "UC1", "duracao": dur, "madeForKids": mfk}


class Regras(unittest.TestCase):
    def setUp(self):
        self.mod = md.Moderador(CFG)

    def test_bloqueio_por_id(self):
        self.assertEqual(self.mod.motivo(ep("BLOQ0000001"), ADULTO), "bloqueado")

    def test_palavra_sem_acento_nem_caixa_e_por_palavra_inteira(self):
        self.assertEqual(self.mod.motivo(ep("a" * 11, "PORNÔ grátis"), ADULTO), "palavra")
        self.assertEqual(self.mod.motivo(ep("a" * 11, "x", ), ADULTO, "seu Filho-da-Puta"), "palavra")
        self.assertIsNone(self.mod.motivo(ep("a" * 11, "pornografia didática"), ADULTO))  # não é a palavra

    def test_lista_kids_so_vale_no_kids(self):
        self.assertIsNone(self.mod.motivo(ep("a" * 11, "Filme de Terror"), ADULTO))
        self.assertEqual(self.mod.motivo(ep("a" * 11, "Filme de Terror"), KIDS), "palavra")

    def test_kids_exige_made_for_kids_e_duracao(self):
        self.assertEqual(self.mod.motivo(ep("a" * 11, mfk=False), KIDS), "kidsNaoInfantil")
        self.assertEqual(self.mod.motivo(ep("a" * 11, dur=3601), KIDS), "kidsDuracao")
        self.assertIsNone(self.mod.motivo(ep("a" * 11, dur=3600), KIDS))
        self.assertIsNone(self.mod.motivo(ep("COLE0000001", dur=7200), KIDS))
        self.assertIsNone(self.mod.motivo(ep("a" * 11, "Coletanea de musicas", dur=7200), KIDS))

    def test_classificacao(self):
        self.assertEqual(self.mod.classificacao_canal(ADULTO), "14")
        self.assertEqual(self.mod.classificacao_canal({"id": "jazz"}), "14")
        self.assertEqual(self.mod.classificacao_canal(KIDS), "livre")

    def test_filtrar_conta_por_motivo(self):
        eps = [ep("BLOQ0000001"), ep("b" * 11, mfk=False), ep("c" * 11)]
        self.assertEqual([e["videoId"] for e in self.mod.filtrar(eps, KIDS)], ["c" * 11])
        self.assertEqual(self.mod.resumo(), {"total": 2, "porMotivo": {"bloqueado": 1, "kidsNaoInfantil": 1},
                                             "porCanal": {"kids": {"bloqueado": 1, "kidsNaoInfantil": 1}}})

    def test_config_versionada_e_valida(self):
        cfg = md.carregar(os.path.join(os.path.dirname(__file__), "..", "data", "moderacao.json"))
        mod = md.Moderador(cfg)
        self.assertEqual(mod.classificacao_fonte("alanzoka"), "14")
        self.assertIsNone(mod.motivo(ep("a" * 11, "Faça um bolo de cenoura"), KIDS))  # 'faça' ≠ palavra proibida
        self.assertEqual(mod.motivo(ep("a" * 11, "vídeo PORNÔ"), ADULTO), "palavra")
        self.assertEqual(mod.motivo(ep("a" * 11, "Conteúdo +18 liberado"), ADULTO), "palavra")
        self.assertIsNone(mod.motivo(ep("a" * 11, "Novidades do React"), ADULTO, "Requer React 18+"))


def grade(eps):
    return {"versao": 1, "epoca": EPOCA, "categorias": [], "canais": [
        {"id": "kids", "numero": 100, "nome": "K", "categoria": "kids", "kids": True,
         "fontes": [{"nome": "A", "channelId": "UC1"}], "episodios": eps}]}


class Monitor(unittest.TestCase):
    def test_bloqueados_saem_sem_quebrar_o_agora_e_status_conta(self):
        eps = [ep("v%010d" % i, dur=1800) for i in range(6)]
        eps[1] = ep("BLOQ0000001", dur=1800)
        vids = {e["videoId"]: video(e["videoId"], dur="PT30M") for e in eps}
        agora = E0 + 2 * 1800 + 5  # no ar: item 2, segundo 5
        mod = md.Moderador(CFG)
        g, st = m.monitorar(grade(eps), m.mg.Api("k", FakeHttp(vids, {"UC1"})), agora,
                            {"canais": {"kids": {"filtrados": {"bloqueado": 3}}}}, mod=mod)
        c = g["canais"][0]
        self.assertNotIn("BLOQ0000001", [e["videoId"] for e in c["episodios"]])
        idx, seg = m.ponto(c["episodios"], m.epoca_s(g), c["deslocamento"], agora)
        self.assertEqual((c["episodios"][idx]["videoId"], seg), ("v0000000002", 5))
        self.assertEqual(st["canais"]["kids"]["filtrados"], {"bloqueado": 4})
        self.assertEqual(st["canais"]["kids"]["classificacao"], "livre")
        self.assertEqual(st["moderacao"]["filtradosNestaExecucao"], {"bloqueado": 1})


class Montar(unittest.TestCase):
    def test_montar_canal_filtra_e_classifica(self):
        def it(v, titulo, mfk):
            x = video(v, dur="PT10M", titulo=titulo)
            x["status"]["madeForKids"] = mfk
            x["snippet"]["description"] = "um final sangrento" if v == "d" * 11 else ""
            return x
        vids = {"a" * 11: it("a" * 11, "ok", True), "b" * 11: it("b" * 11, "ok", False),
                "d" * 11: it("d" * 11, "ok", True), "BLOQ0000001": it("BLOQ0000001", "ok", True)}

        class Http(FakeHttp):
            def __call__(self, url):
                if "/playlistItems?" in url:
                    return {"items": [{"contentDetails": {"videoId": v}} for v in vids]}
                return super().__call__(url)
        mod = md.Moderador(CFG)
        c = {"id": "kids", "kids": True, "fontes": [{"nome": "A", "channelId": "UC1"}]}
        canal, _, _ = mg.montar_canal(c, {"UC1": "UU1"}, 3600, mg.Api("k", Http(vids, set())), mod)
        self.assertEqual([e["videoId"] for e in canal["episodios"]], ["a" * 11])
        self.assertEqual(canal["classificacao"], "livre")
        self.assertEqual(mod.resumo()["porMotivo"], {"kidsNaoInfantil": 1, "palavra": 1, "bloqueado": 1})


class Kids(unittest.TestCase):
    def test_busca_fundo_e_balanceia_ate_o_alvo(self):
        """Criador A só tem não-infantis; B tem infantis em várias páginas: B é lido até o alvo."""
        def it(v, mfk):
            x = video(v, dur="PT30M")
            x["status"]["madeForKids"] = mfk
            return x
        paginas = {"UUA": [["A%010d" % (p * 2 + i) for i in range(2)] for p in range(3)],
                   "UUB": [["B%010d" % (p * 2 + i) for i in range(2)] for p in range(10)]}
        vids = {v: it(v, v[0] == "B") for pl in paginas.values() for pg in pl for v in pg}

        class Http(FakeHttp):
            def __call__(self, url):
                if "/playlistItems?" in url:
                    q = dict(urllib.parse.parse_qsl(url.split("?")[1]))
                    n = int(q.get("pageToken", 0))
                    pl = paginas[q["playlistId"]]
                    r = {"items": [{"contentDetails": {"videoId": v}} for v in pl[n]]}
                    if n + 1 < len(pl):
                        r["nextPageToken"] = str(n + 1)
                    return r
                return super().__call__(url)
        mod = md.Moderador(CFG)
        c = {"id": "kids", "kids": True, "fontes": [{"nome": "A", "channelId": "UCA"}, {"nome": "B", "channelId": "UCB"}]}
        api = mg.Api("k", Http(vids, set()))
        canal, sem, _ = mg.montar_canal(c, {"UCA": "UUA", "UCB": "UUB"}, 3 * 3600, api, mod)
        self.assertEqual(sem, ["A"])
        self.assertEqual(sum(e["duracao"] for e in canal["episodios"]), 3 * 3600)
        self.assertTrue(all(e["madeForKids"] for e in canal["episodios"]))
        self.assertEqual(mod.resumo()["porMotivo"], {"kidsNaoInfantil": 4})  # A desiste após 2 páginas vazias

    def test_respeita_limite_de_cota(self):
        api = mg.Api("k", lambda u: {"items": [], "nextPageToken": "x"})
        api.cota = 99
        listas, pags = mg.videos_kids([{"channelId": "UC1"}], {"UC1": "UU1"}, 3600, api, md.Moderador(CFG), KIDS,
                                      limite_cota=100)
        self.assertEqual(pags, [0])


class Mesclar(unittest.TestCase):
    def test_troca_so_os_canais_pedidos_e_modera_o_resto(self):
        base = {"versao": 1, "validadoEm": "x", "canais": [
            {"id": "kids", "kids": True, "episodios": [ep("a" * 11)]},
            {"id": "jazz", "episodios": [ep("BLOQ0000001"), ep("b" * 11)]}]}
        nova = {"validadoEm": "y", "canais": [{"id": "kids", "kids": True, "episodios": [ep("c" * 11)]}]}
        g = mg.mesclar(base, nova, {"kids"}, md.Moderador(CFG))
        self.assertEqual([[e["videoId"] for e in c["episodios"]] for c in g["canais"]], [["c" * 11], ["b" * 11]])
        self.assertEqual((g["validadoEm"], g["canais"][1]["classificacao"]), ("y", "14"))


class Cli(unittest.TestCase):
    def test_bloquear_listar_desbloquear(self):
        with tempfile.TemporaryDirectory() as d:
            arq = os.path.join(d, "m.json")
            moderar.gravar(arq, {"bloqueioVideos": []})
            saida = []
            base = ["--arquivo", arq]
            self.assertEqual(moderar.main(base + ["bloquear", "https://www.youtube.com/watch?v=abcdefghijk&t=3",
                                                  "--motivo", "violência"], hoje="2026-12-05", out=saida.append), 0)
            self.assertEqual(json.load(open(arq))["bloqueioVideos"],
                             [{"videoId": "abcdefghijk", "motivo": "violência", "em": "2026-12-05"}])
            moderar.main(base + ["listar"], out=saida.append)
            self.assertIn("abcdefghijk  2026-12-05  violência", saida)
            self.assertEqual(moderar.main(base + ["desbloquear", "abcdefghijk"], out=saida.append), 0)
            self.assertEqual(json.load(open(arq))["bloqueioVideos"], [])
            self.assertEqual(moderar.main(base + ["desbloquear", "abcdefghijk"], out=saida.append), 1)
            self.assertEqual(moderar.main(base + ["bloquear", "curto", "--motivo", "x"], out=saida.append), 2)


if __name__ == "__main__":
    unittest.main()
