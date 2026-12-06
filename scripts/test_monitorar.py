import json
import os
import tempfile
import unittest
import urllib.parse

import monitorar as m

EPOCA = "2026-01-01T00:00:00Z"
E0 = m.epoca_s({"epoca": EPOCA})


def ep(v, d):
    return {"videoId": v, "titulo": v, "canal": "c", "channelId": "UC1", "duracao": d, "embeddable": True}


def video(v, publico=True, emb=True, live="none", dur="PT10M", titulo=None):
    return {"id": v, "status": {"privacyStatus": "public" if publico else "private", "embeddable": emb},
            "snippet": {"liveBroadcastContent": live, "title": titulo or v, "channelTitle": "C", "channelId": "UC1"},
            "contentDetails": {"duration": dur}}


class FakeHttp:
    """Simula a Data API: vídeos e canais conhecidos; registra chamadas."""

    def __init__(self, videos, canais, lives=None, falhar=False):
        self.videos, self.canais, self.lives, self.falhar = videos, canais, lives or {}, falhar
        self.rotas = []

    def __call__(self, url):
        rota = url.split("/v3/")[1].split("?")[0]
        q = dict(urllib.parse.parse_qsl(url.split("?")[1]))
        self.rotas.append(rota)
        if self.falhar:
            raise OSError("rede")
        if rota == "videos":
            return {"items": [self.videos[i] for i in q["id"].split(",") if i in self.videos]}
        if rota == "channels":
            return {"items": [{"id": i} for i in q["id"].split(",") if i in self.canais]}
        if rota == "playlistItems":
            return {"items": [{"contentDetails": {"videoId": v}} for v in self.lives.get(q["playlistId"], [])]}
        raise AssertionError(rota)


class Sincronia(unittest.TestCase):
    def test_ponto(self):
        eps = [ep("a" * 11, 100), ep("b" * 11, 50)]
        self.assertEqual(m.ponto(eps, 0, 0, 120), (1, 20))
        self.assertEqual(m.ponto(eps, 0, 10, 120), (1, 10))
        self.assertEqual(m.ponto(eps, 0, 0, 150), (0, 0))

    def test_ancorar_mantem_episodio_atual(self):
        a, b, c = ep("a" * 11, 100), ep("b" * 11, 50), ep("c" * 11, 70)
        agora = 1000  # 1000 % 220 = 120 → b, segundo 20
        self.assertEqual(m.ponto([a, b, c], 0, 0, agora), (1, 20))
        d = m.ancorar([a, b, c], 0, [b, c], 0, agora)
        self.assertEqual(m.ponto([b, c], 0, d, agora), (0, 20))

    def test_ancorar_episodio_removido_vai_para_o_proximo(self):
        a, b, c = ep("a" * 11, 100), ep("b" * 11, 50), ep("c" * 11, 70)
        d = m.ancorar([a, b, c], 0, [a, c], 0, 1000)
        self.assertEqual(m.ponto([a, c], 0, d, 1000), (1, 0))


class Estado(unittest.TestCase):
    def test_classificar(self):
        self.assertEqual(m.classificar(0, False), "fora")
        self.assertEqual(m.classificar(0, False, live_no_ar=True), "ok")
        self.assertEqual(m.classificar(5, False), "degradado")
        self.assertEqual(m.classificar(5, False, live_no_ar=True), "ok")
        self.assertEqual(m.classificar(30, True), "degradado")
        self.assertEqual(m.classificar(30, False), "ok")

    def test_transicoes_so_para_pior_e_mudanca(self):
        ant = {"canais": {"a": {"estado": "ok"}, "b": {"estado": "fora"}, "c": {"estado": "degradado"}}}
        atual = {"canais": {"a": {"estado": "fora", "motivo": "x"}, "b": {"estado": "fora"},
                            "c": {"estado": "ok"}, "d": {"estado": "degradado"}}}
        self.assertEqual([(a["canal"], a["de"], a["para"]) for a in m.transicoes(ant, atual)],
                         [("a", "ok", "fora"), ("d", "ok", "degradado")])

    def test_alerta_sem_url_so_loga_e_falha_de_post_nao_derruba(self):
        logs, posts = [], []
        a = [{"canal": "x", "nome": "X", "de": "ok", "para": "fora", "motivo": "m"}]
        m.enviar_alertas(a, "", post=lambda u, d: posts.append(d), log=logs.append)
        self.assertEqual(posts, [])
        self.assertIn("ok → fora", logs[0])

        def ruim(u, d):
            raise OSError("x")
        m.enviar_alertas(a, "https://exemplo.invalid/h", post=ruim, log=logs.append)
        self.assertTrue(any("falha ao enviar" in l for l in logs))


def grade_base():
    eps = [ep("v%010d" % i, 3600) for i in range(24)]
    return {"versao": 1, "epoca": EPOCA, "categorias": [{"id": "musica"}], "canais": [
        {"id": "lofi", "numero": 400, "nome": "Lo-fi", "categoria": "musica",
         "fontes": [{"nome": "A", "channelId": "UC1"}], "episodios": eps},
        {"id": "morto", "numero": 401, "nome": "Morto", "categoria": "musica",
         "fontes": [{"nome": "B", "channelId": "UC2"}], "episodios": [ep("z" * 11, 600)]},
    ]}


class Monitorar(unittest.TestCase):
    def setUp(self):
        self.vids = {e["videoId"]: video(e["videoId"], dur="PT1H") for e in grade_base()["canais"][0]["episodios"]}
        self.vids["v0000000003"] = video("v0000000003", emb=False)
        del self.vids["v0000000004"]
        self.vids["LIVE0000001"] = video("LIVE0000001", live="live", titulo="lofi hip hop radio")
        self.vids["LIVE0000002"] = video("LIVE0000002", live="live", titulo="sleep radio")
        self.fontes = {"canais": [{"id": "lofi", "live": {"nome": "A", "channelId": "UC1", "preferir": "lofi hip hop"}}]}

    def rodar(self, http, anterior=None, agora=E0 + 5 * 3600 + 7):
        api = m.mg.Api("k", http)
        return m.monitorar(grade_base(), api, agora, anterior, fontes=self.fontes), api

    def test_remove_mortos_estado_live_e_cota(self):
        http = FakeHttp(self.vids, {"UC1"}, {"UULV1": ["LIVE0000002", "LIVE0000001"]})
        (g, st), api = self.rodar(http)
        lofi = st["canais"]["lofi"]
        self.assertEqual(lofi["videos"], 22)
        self.assertEqual(lofi["removidosNestaChecagem"], 2)
        self.assertEqual(lofi["estado"], "ok")
        self.assertEqual(lofi["live"], "no_ar")
        self.assertEqual(g["canais"][0]["live"]["videoId"], "LIVE0000001")  # preferido
        self.assertEqual(st["canais"]["morto"]["estado"], "fora")
        self.assertEqual([c["id"] for c in g["canais"]], ["lofi"])
        self.assertEqual(http.rotas.count("search"), 0)
        self.assertEqual(api.cota, len(http.rotas))

    def test_agora_continua_coerente(self):
        agora = E0 + 5 * 3600 + 7  # no ar: v0000000005, segundo 7
        http = FakeHttp(self.vids, {"UC1"})
        (g, _), _ = self.rodar(http, agora=agora)
        c = g["canais"][0]
        i, t = m.ponto(c["episodios"], E0, c["deslocamento"], agora)
        self.assertEqual((c["episodios"][i]["videoId"], t), ("v0000000005", 7))

    def test_live_fora_e_fonte_com_erro(self):
        http = FakeHttp(self.vids, set(), {"UULV1": []})
        (g, st), _ = self.rodar(http)
        self.assertEqual(st["canais"]["lofi"]["live"], "fora")
        self.assertEqual(st["canais"]["lofi"]["estado"], "degradado")
        self.assertFalse(g["canais"][0]["live"]["noAr"])


class Atualizar(unittest.TestCase):
    def test_incremental_so_consulta_uploads_novos(self):
        g = grade_base()
        fontes = {"epoca": EPOCA, "categorias": g["categorias"], "canais": [
            {"id": "lofi", "numero": 400, "nome": "Lo-fi", "categoria": "musica",
             "fontes": [{"nome": "A", "channelId": "UC1"}]}]}

        class Http(FakeHttp):
            def __call__(s, url):
                if "/channels?" in url:
                    s.rotas.append("channels")
                    return {"items": [{"id": "UC1", "contentDetails": {"relatedPlaylists": {"uploads": "UU1"}}}]}
                if "/videos?" in url:
                    s.consultados = url.split("id=")[1].split("&")[0]
                return super().__call__(url)
        vids = {"NOVO0000001": video("NOVO0000001", dur="PT1H")}
        http = Http(vids, {"UC1"}, {"UU1": ["NOVO0000001", "v0000000000", "v0000000001"]})
        api = m.mg.Api("k", http)
        nova = m.atualizar(g, fontes, api, "2026-12-05")
        eps = nova["canais"][0]["episodios"]
        self.assertEqual(eps[0]["videoId"], "NOVO0000001")
        self.assertEqual(http.consultados, "NOVO0000001")
        self.assertEqual(api.cota, 3)  # channels + playlistItems + videos
        self.assertLessEqual(sum(e["duracao"] for e in eps), 24 * 3600 * 1.1 + 3600)

    def test_incremental_com_fonte_por_playlist_le_a_playlist(self):
        g = grade_base()
        g["canais"][0]["fontes"] = [{"nome": "A", "channelId": "UC1", "playlistId": "PLdoc"}]
        fontes = {"epoca": EPOCA, "categorias": g["categorias"], "canais": [
            {"id": "lofi", "numero": 400, "nome": "Lo-fi", "categoria": "musica",
             "fontes": [{"nome": "A", "channelId": "UC1", "playlistId": "PLdoc"}]}]}
        vids = {"NOVO0000001": video("NOVO0000001", dur="PT1H")}
        http = FakeHttp(vids, {"UC1"}, {"PLdoc": ["NOVO0000001", "v0000000000"]})
        api = m.mg.Api("k", http)
        nova = m.atualizar(g, fontes, api, "2026-12-05")
        self.assertEqual(nova["canais"][0]["episodios"][0]["videoId"], "NOVO0000001")
        self.assertEqual(nova["canais"][0]["fontes"][0]["playlistId"], "PLdoc")
        self.assertEqual(api.cota, 2)  # playlistItems + videos, sem channels


class Main(unittest.TestCase):
    def test_falha_da_api_mantem_a_grade(self):
        with tempfile.TemporaryDirectory() as d:
            gp, sp = os.path.join(d, "g.json"), os.path.join(d, "s.json")
            m.gravar_json(gp, grade_base())
            m.gravar_json(sp, {"canais": {}})
            antes = open(gp).read()
            rc = m.main(["--grade", gp, "--status", sp, "--fontes", os.path.join(d, "nada.json")],
                        env={"YOUTUBE_API_KEY": "SEGREDO"}, http_get=FakeHttp({}, set(), falhar=True))
            self.assertEqual(rc, 1)
            self.assertEqual(open(gp).read(), antes)
            self.assertIn("ultimoErro", json.load(open(sp)))

    def test_execucao_grava_grade_e_status(self):
        t = Monitorar()
        t.setUp()
        with tempfile.TemporaryDirectory() as d:
            gp, sp, fp = (os.path.join(d, n) for n in ("g.json", "s.json", "f.json"))
            m.gravar_json(gp, grade_base())
            m.gravar_json(fp, t.fontes)
            posts = []
            rc = m.main(["--grade", gp, "--status", sp, "--fontes", fp],
                        env={"YOUTUBE_API_KEY": "k", "ALERTA_WEBHOOK_URL": "https://x.invalid"},
                        http_get=FakeHttp(t.vids, {"UC1", "UC2"}, {"UULV1": ["LIVE0000001"]}),
                        post=lambda u, p: posts.append(p))
            self.assertEqual(rc, 0)
            st = json.load(open(sp))
            for campo in ("geradoEm", "cota", "canais"):
                self.assertIn(campo, st)
            self.assertIn("estimadaDia", st["cota"])
            self.assertEqual([p["canal"] for p in posts], ["morto"])
            self.assertEqual(len(json.load(open(gp))["canais"]), 1)

    def test_moderacao_automatica_por_erros_do_player(self):
        import time as _t
        from painel.coletor import Banco
        t = Monitorar()
        t.setUp()
        agora = _t.time()
        with tempfile.TemporaryDirectory() as d:
            gp, sp, fp = (os.path.join(d, n) for n in ("g.json", "s.json", "f.json"))
            m.gravar_json(gp, grade_base())
            m.gravar_json(fp, t.fontes)
            b = Banco(os.path.join(d, "audiencia.db"))  # ao lado da grade, como em /var/lib/sintoniza
            ruim = "v0000000007"
            for h in range(3):
                for _ in range(2):
                    b.registrar({"tipo": "erro_player", "canal": "lofi", "plataforma": "app", "idioma": "pt-BR",
                                 "codigo": 150, "video": ruim}, agora - h * 3600)
            b.fechar()
            rc = m.main(["--grade", gp, "--status", sp, "--fontes", fp], env={"YOUTUBE_API_KEY": "k"},
                        http_get=FakeHttp(t.vids, {"UC1", "UC2"}, {"UULV1": ["LIVE0000001"]}), post=lambda u, p: None,
                        agora=agora)
            self.assertEqual(rc, 0)
            ids = {e["videoId"] for c in json.load(open(gp))["canais"] for e in c["episodios"]}
            self.assertNotIn(ruim, ids)
            self.assertIn("v0000000008", ids)
            self.assertEqual(json.load(open(sp))["canais"]["lofi"]["filtrados"].get("errosPlayer"), 1)
            est = json.load(open(os.path.join(d, "moderacao-erros.json")))
            self.assertEqual(list(est["bloqueados"]), [ruim])

    def test_sem_banco_do_coletor_nada_muda(self):
        t = Monitorar()
        t.setUp()
        with tempfile.TemporaryDirectory() as d:
            gp, sp, fp = (os.path.join(d, n) for n in ("g.json", "s.json", "f.json"))
            m.gravar_json(gp, grade_base())
            m.gravar_json(fp, t.fontes)
            rc = m.main(["--grade", gp, "--status", sp, "--fontes", fp], env={"YOUTUBE_API_KEY": "k"},
                        http_get=FakeHttp(t.vids, {"UC1", "UC2"}, {"UULV1": ["LIVE0000001"]}), post=lambda u, p: None)
            self.assertEqual(rc, 0)
            self.assertFalse(os.path.exists(os.path.join(d, "moderacao-erros.json")))

    def test_sem_chave(self):
        self.assertEqual(m.main(["--grade", "x", "--status", "y"], env={}), 2)


if __name__ == "__main__":
    unittest.main()
