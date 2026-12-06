import json
import os
import tempfile
import unittest
import urllib.parse
from unittest import mock

import montar_grade as mg


def resposta_api(itens):
    return {"items": itens}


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


def item(vid, dur="PT10M5S", embeddable=True, canal="UCx", titulo="T", kids=None,
         live="none", privacidade="public"):
    st = {"embeddable": embeddable, "privacyStatus": privacidade}
    if kids is not None:
        st["madeForKids"] = kids
    return {
        "id": vid,
        "contentDetails": {"duration": dur},
        "status": st,
        "snippet": {"title": titulo, "channelId": canal, "channelTitle": "Criador",
                    "liveBroadcastContent": live},
    }


class ApiFalsa:
    """Roteia URLs da API para dados em memória e registra as chamadas."""

    def __init__(self, videos, uploads, busca=None, playlists=None):
        self.videos = {v["id"]: v for v in videos}
        self.playlists = playlists or {}  # playlistId específica -> [videoIds]
        self.uploads = uploads  # channelId -> [videoIds]
        self.busca = busca or {}
        self.chamadas = []

    def __call__(self, url):
        u = urllib.parse.urlparse(url)
        q = dict(urllib.parse.parse_qsl(u.query))
        rota = u.path.rsplit("/", 1)[-1]
        self.chamadas.append(rota)
        if rota == "videos":
            return {"items": [self.videos[i] for i in q["id"].split(",") if i in self.videos]}
        if rota == "channels":
            return {"items": [{"id": c, "contentDetails": {"relatedPlaylists": {"uploads": "UU" + c[2:]}}}
                              for c in q["id"].split(",") if c in self.uploads]}
        if rota == "playlistItems":
            pl = q["playlistId"]
            ids = self.playlists[pl] if pl in self.playlists else self.uploads.get("UC" + pl[2:], [])
            ini = int(q.get("pageToken") or 0)
            pag = ids[ini:ini + 50]
            r = {"items": [{"contentDetails": {"videoId": v}} for v in pag]}
            if ini + 50 < len(ids):
                r["nextPageToken"] = str(ini + 50)
            return r
        if rota == "search":
            cid = self.busca.get(q["q"])
            return {"items": [{"id": {"channelId": cid}}] if cid else []}
        raise AssertionError(rota)


class TestMontagem(unittest.TestCase):
    def fontes(self, kids=False, fontes=None):
        return {
            "epoca": "2026-01-01T00:00:00Z",
            "categorias": [{"id": "tech"}],
            "canais": [{"id": "dev", "numero": 200, "nome": "Dev", "categoria": "tech",
                        "idioma": "pt", "kids": kids,
                        "fontes": fontes or [{"nome": "A", "videoExemplo": "exA"},
                                             {"nome": "B", "videoExemplo": "exB"}]}],
        }

    def test_filtra_e_intercala_criadores(self):
        api = ApiFalsa(
            [item("exA", canal="UCa"), item("exB", canal="UCb"),
             item("a1", canal="UCa"), item("a2", canal="UCa", embeddable=False),
             item("a3", canal="UCa", dur="PT45S"),               # short
             item("a4", canal="UCa", live="upcoming", dur="P0D"),  # agendado
             item("a5", canal="UCa", privacidade="unlisted"),
             item("b1", canal="UCb", dur="PT1H"), item("b2", canal="UCb")],
            {"UCa": ["a1", "a2", "a3", "a4", "a5", "sumiu"], "UCb": ["b1", "b2"]})
        grade, rel = mg.montar(self.fontes(), "k", http_get=api, hoje="2026-12-05")
        eps = grade["canais"][0]["episodios"]
        self.assertEqual([e["videoId"] for e in eps], ["a1", "b1", "b2"])
        self.assertEqual(eps[0]["duracao"], 605)
        self.assertTrue(all(e["embeddable"] and "revalidar" not in e for e in eps))
        self.assertEqual(grade["validadoEm"], "2026-12-05")
        self.assertEqual(grade["epoca"], "2026-01-01T00:00:00Z")
        self.assertEqual(grade["canais"][0]["fontes"][0]["channelId"], "UCa")
        self.assertNotIn("search", api.chamadas)
        self.assertEqual(rel["cota"], len(api.chamadas))  # todas custam 1

    def test_kids_prioriza_made_for_kids(self):
        api = ApiFalsa([item("exA", canal="UCa"), item("n1", canal="UCa", kids=False),
                        item("k1", canal="UCa", kids=True)],
                       {"UCa": ["n1", "k1"]})
        f = self.fontes(kids=True, fontes=[{"nome": "A", "videoExemplo": "exA"}])
        grade, _ = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        self.assertEqual([e["videoId"] for e in grade["canais"][0]["episodios"]], ["k1", "n1"])

    def test_para_ao_atingir_alvo(self):
        ids = [f"v{i:02d}" for i in range(120)]
        api = ApiFalsa([item("exA", canal="UCa")] + [item(v, canal="UCa", dur="PT1H") for v in ids],
                       {"UCa": ids})
        f = self.fontes(fontes=[{"nome": "A", "videoExemplo": "exA"}])
        grade, rel = mg.montar(f, "k", http_get=api, hoje="2026-12-05", alvo_horas=24)
        self.assertEqual(len(grade["canais"][0]["episodios"]), 24)
        self.assertEqual(api.chamadas.count("playlistItems"), 1)

    def test_resolve_por_busca_e_remove_canal_vazio(self):
        api = ApiFalsa([], {"UCz": []}, busca={"Z": "UCz"})
        f = self.fontes(fontes=[{"nome": "Z", "videoExemplo": "sumiu"}])
        grade, rel = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        self.assertEqual(grade["canais"], [])
        self.assertIn("search", api.chamadas)
        self.assertEqual(rel["canaisRemovidos"][0]["id"], "dev")
        self.assertGreaterEqual(rel["cota"], 100)

    def test_channel_id_conhecido_nao_consulta_exemplo(self):
        api = ApiFalsa([item("v1", canal="UCa")], {"UCa": ["v1"]})
        f = self.fontes(fontes=[{"nome": "A", "videoExemplo": "exA", "channelId": "UCa"}])
        grade, _ = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        self.assertEqual(len(grade["canais"][0]["episodios"]), 1)
        self.assertEqual(api.chamadas.count("videos"), 1)

    def test_fonte_por_playlist_especifica_le_so_a_playlist(self):
        api = ApiFalsa([item("p1", canal="UCt"), item("p2", canal="UCt"), item("n1", canal="UCt")],
                       {"UCt": ["n1"]}, playlists={"PLdoc": ["p1", "p2"]})
        f = self.fontes(fontes=[{"nome": "TV", "channelId": "UCt", "playlistId": "PLdoc"}])
        grade, rel = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        c = grade["canais"][0]
        self.assertEqual([e["videoId"] for e in c["episodios"]], ["p1", "p2"])  # nada dos uploads
        self.assertEqual(c["fontes"], [{"nome": "TV", "channelId": "UCt", "playlistId": "PLdoc"}])
        self.assertNotIn("channels", api.chamadas)  # sem uploads a resolver: nem channels.list
        self.assertEqual(rel["cota"], len(api.chamadas))

    def test_mistura_fonte_por_playlist_e_por_uploads(self):
        api = ApiFalsa([item("p1", canal="UCt"), item("a1", canal="UCa")],
                       {"UCa": ["a1"], "UCt": ["x"]}, playlists={"PLdoc": ["p1"]})
        f = self.fontes(fontes=[{"nome": "TV", "channelId": "UCt", "playlistId": "PLdoc"},
                                {"nome": "A", "channelId": "UCa"}])
        grade, _ = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        self.assertEqual([e["videoId"] for e in grade["canais"][0]["episodios"]], ["p1", "a1"])
        self.assertEqual(grade["canais"][0]["fontes"][1], {"nome": "A", "channelId": "UCa"})

    def test_duas_playlists_do_mesmo_canal(self):
        api = ApiFalsa([item("p1", canal="UCt"), item("q1", canal="UCt")], {},
                       playlists={"PL1": ["p1"], "PL2": ["q1"]})
        f = self.fontes(fontes=[{"nome": "TV a", "channelId": "UCt", "playlistId": "PL1"},
                                {"nome": "TV b", "channelId": "UCt", "playlistId": "PL2"}])
        grade, _ = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        self.assertEqual([e["videoId"] for e in grade["canais"][0]["episodios"]], ["p1", "q1"])

    def test_duracao_max_do_canal_descarta_maratonas(self):
        api = ApiFalsa([item("p1", canal="UCt", dur="PT1H"), item("p2", canal="UCt", dur="PT8H"),
                        item("p3", canal="UCt", dur="PT2H")], {}, playlists={"PL": ["p1", "p2", "p3"]})
        f = self.fontes(fontes=[{"nome": "T", "channelId": "UCt", "playlistId": "PL"}])
        f["canais"][0]["duracaoMaxMin"] = 180
        grade, _ = mg.montar(f, "k", http_get=api, hoje="2026-12-05")
        c = grade["canais"][0]
        self.assertEqual([e["videoId"] for e in c["episodios"]], ["p1", "p3"])
        self.assertNotIn("duracaoMaxMin", c)  # é config de montagem, não vai para a grade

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
                json.dump(self.fontes(fontes=[{"nome": "A", "videoExemplo": "ok1"}]), f)
            api = ApiFalsa([item("ok1", canal="UCa")], {"UCa": ["ok1"]})
            with mock.patch.object(mg, "_http_get", api):
                cod = mg.main(["--fontes", fontes, "--saida", saida], env={"YOUTUBE_API_KEY": "k"})
            self.assertEqual(cod, 0)
            with open(saida) as f:
                self.assertEqual(len(json.load(f)["canais"][0]["episodios"]), 1)

    def test_main_sem_chave_falha(self):
        self.assertEqual(mg.main([], env={}), 2)


if __name__ == "__main__":
    unittest.main()


class RegiaoBloqueada(unittest.TestCase):
    def it(self, rr=None):
        cd = {"duration": "PT10M", **({"regionRestriction": rr} if rr is not None else {})}
        return {"id": "abcdefghijk", "status": {"privacyStatus": "public", "embeddable": True},
                "snippet": {"liveBroadcastContent": "none", "title": "t"}, "contentDetails": cd}

    def test_sem_restricao_passa(self):
        self.assertTrue(mg.episodio_valido(self.it(), paises=("BR",)))
        self.assertTrue(mg.episodio_valido(self.it({}), paises=("BR",)))

    def test_bloqueado_no_brasil_sai_da_grade_pt(self):
        self.assertIsNone(mg.episodio_valido(self.it({"blocked": ["BR", "PT"]}), paises=("BR",)))
        self.assertTrue(mg.episodio_valido(self.it({"blocked": ["DE"]}), paises=("BR",)))

    def test_lista_de_permitidos(self):
        self.assertIsNone(mg.episodio_valido(self.it({"allowed": ["US", "CA"]}), paises=("BR",)))
        self.assertTrue(mg.episodio_valido(self.it({"allowed": ["BR", "US"]}), paises=("BR",)))

    def test_grade_es_exige_os_tres_paises_foco(self):
        self.assertIsNone(mg.episodio_valido(self.it({"blocked": ["MX"]}), paises=mg.PAISES_ES))
        self.assertIsNone(mg.episodio_valido(self.it({"allowed": ["CO", "AR"]}), paises=mg.PAISES_ES))
        self.assertTrue(mg.episodio_valido(self.it({"allowed": ["CO", "AR", "MX", "CL"]}), paises=mg.PAISES_ES))

    def test_paises_pelo_arquivo_de_fontes(self):
        self.assertEqual(mg.paises_das_fontes("data/fontes.json"), ("BR",))
        self.assertEqual(mg.paises_das_fontes("/root/sintoniza/data/fontes-es.json"), mg.PAISES_ES)

    def test_padrao_do_modulo_e_usado_sem_argumento(self):
        antes = mg.PAISES_ALVO
        try:
            mg.PAISES_ALVO = ("BR",)
            self.assertIsNone(mg.episodio_valido(self.it({"blocked": ["BR"]})))
        finally:
            mg.PAISES_ALVO = antes
