import json
import os
import sqlite3
import tempfile
import unittest
from datetime import datetime, timezone

from painel.coletor import (Banco, EventoInvalido, LimiteTaxa, validar, RETENCAO_DIAS)

CANAIS = {"musica", "cantigas"}
T0 = datetime(2026, 12, 6, 14, 30, tzinfo=timezone.utc).timestamp()


class Validacao(unittest.TestCase):
    def ok(self, **kw):
        base = {"tipo": "sintonia", "canal": "musica", "plataforma": "site", "idioma": "pt-BR"}
        base.update(kw)
        return validar(json.dumps({k: v for k, v in base.items() if v is not None}).encode(), CANAIS)

    def test_aceita_eventos_validos(self):
        self.assertEqual(self.ok()["tipo"], "sintonia")
        self.assertEqual(self.ok(tipo="tempo_assistido")["tipo"], "tempo_assistido")
        self.assertEqual(self.ok(tipo="erro_player", codigo=150)["codigo"], 150)
        self.assertEqual(self.ok(tipo="app_aberto", canal=None, plataforma="app")["canal"], "")
        self.assertEqual(self.ok(tipo="offline", canal=None, plataforma="tv", idioma="es")["plataforma"], "tv")

    def test_rejeita_campos_e_valores_desconhecidos(self):
        for kw in ({"extra": 1}, {"tipo": "clique"}, {"canal": "inexistente"}, {"plataforma": "ios"},
                   {"idioma": "en"}, {"tipo": "erro_player", "codigo": 999}, {"tipo": "erro_player"},
                   {"codigo": 150}, {"tipo": "sintonia", "canal": None}, {"uid": "abc"}):
            with self.assertRaises(EventoInvalido, msg=kw):
                self.ok(**kw)

    def test_rejeita_corpo_ruim(self):
        for corpo in (b"", b"nao-json", b"[]", b"{}", b"x" * 2000):
            with self.assertRaises(EventoInvalido):
                validar(corpo, CANAIS)

    def test_codigo_booleano_nao_passa(self):
        with self.assertRaises(EventoInvalido):
            self.ok(tipo="erro_player", codigo=True)


class Agregacao(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.caminho = os.path.join(self.dir.name, "a.db")
        self.b = Banco(self.caminho)

    def tearDown(self):
        self.b.fechar(); self.dir.cleanup()

    def ev(self, **kw):
        e = {"tipo": "tempo_assistido", "canal": "musica", "plataforma": "site", "idioma": "pt-BR", "codigo": 0}
        e.update(kw)
        return e

    def test_agrega_por_hora_canal_sem_dado_bruto(self):
        for _ in range(3):
            self.b.registrar(self.ev(), agora=T0)
        self.b.registrar(self.ev(canal="cantigas"), agora=T0)
        self.b.registrar(self.ev(), agora=T0 + 3600)
        linhas = sqlite3.connect(self.caminho).execute(
            "select hora, tipo, canal, n from agregados order by hora, canal").fetchall()
        self.assertEqual(linhas, [("2026-12-06T14", "tempo_assistido", "cantigas", 1),
                                  ("2026-12-06T14", "tempo_assistido", "musica", 3),
                                  ("2026-12-06T15", "tempo_assistido", "musica", 1)])
        cols = [c[1] for c in sqlite3.connect(self.caminho).execute("pragma table_info(agregados)")]
        for proibido in ("ip", "ua", "user_agent", "cookie", "uid", "id_cliente"):
            self.assertNotIn(proibido, cols)

    def test_retencao_13_meses(self):
        self.assertGreaterEqual(RETENCAO_DIAS, 395)
        velho = T0 - (RETENCAO_DIAS + 2) * 86400
        self.b.registrar(self.ev(), agora=velho)
        self.b.registrar(self.ev(), agora=T0)
        self.b.limpar(agora=T0)
        horas = [h for (h,) in sqlite3.connect(self.caminho).execute("select hora from agregados")]
        self.assertEqual(horas, ["2026-12-06T14"])

    def test_consultas_do_painel(self):
        for _ in range(30):
            self.b.registrar(self.ev(), agora=T0)
        for _ in range(6):
            self.b.registrar(self.ev(canal="cantigas", plataforma="app"), agora=T0)
        self.b.registrar(self.ev(tipo="erro_player", codigo=150), agora=T0)
        self.b.registrar(self.ev(tipo="erro_player", codigo=150), agora=T0)
        self.b.registrar(self.ev(tipo="sintonia"), agora=T0)
        # 14:30 → 30 min decorridos na hora: 30 minutos assistidos = 1 espectador médio
        agora = dict(self.b.audiencia_agora(agora=T0))
        self.assertAlmostEqual(agora["musica"], 1.0)
        self.assertAlmostEqual(agora["cantigas"], 0.2)
        self.assertEqual(self.b.erros(dias=7, agora=T0), [("musica", 150, 2)])
        self.assertEqual(dict(self.b.por_plataforma(dias=7, agora=T0)), {"site": 30, "app": 6})
        self.assertEqual(self.b.top_canais(dias=7, agora=T0)[0], ("musica", 30, 1))
        self.assertEqual(self.b.por_dia(dias=7, agora=T0, canal="musica")[-1], ("2026-12-06", 30))
        self.assertEqual(len(self.b.por_dia(dias=7, agora=T0)), 7)


class Taxa(unittest.TestCase):
    def test_limite_por_cliente_e_recupera(self):
        lim = LimiteTaxa(por_minuto=3)
        self.assertEqual([lim.permitir("a", agora=0) for _ in range(4)], [True, True, True, False])
        self.assertTrue(lim.permitir("b", agora=0))
        self.assertTrue(lim.permitir("a", agora=61))

    def test_nao_guarda_cliente_para_sempre(self):
        lim = LimiteTaxa(por_minuto=3)
        for i in range(100):
            lim.permitir(f"c{i}", agora=0)
        lim.permitir("x", agora=500)
        self.assertLessEqual(len(lim._baldes), 1)


if __name__ == "__main__":
    unittest.main()


class PlayerResiliente(unittest.TestCase):
    VIDEOS = {"musica": {"abcdefghijk", "LIVE_000001"}, "cantigas": {"zzzzzzzzzzz"}}

    def ev(self, **kw):
        base = {"tipo": "erro_player", "canal": "musica", "plataforma": "site", "idioma": "pt-BR", "codigo": 150}
        base.update(kw)
        return validar(json.dumps({k: v for k, v in base.items() if v is not None}).encode(), CANAIS, self.VIDEOS)

    def test_codigos_novos(self):
        self.assertEqual(self.ev(codigo=153)["codigo"], 153)
        self.assertEqual(self.ev(codigo=900)["codigo"], 900)  # travou sem tocar

    def test_video_validacao_estrita(self):
        self.assertEqual(self.ev(video="abcdefghijk")["video"], "abcdefghijk")
        self.assertNotIn("video", self.ev())
        for kw in ({"video": "zzzzzzzzzzz"},            # vídeo de outro canal
                   {"video": "naoexiste000"[:11] + "x"},  # tamanho errado
                   {"video": "abc def ghi"},             # caractere inválido
                   {"video": 12345678901},               # não é texto
                   {"video": "aaaaaaaaaaa"},             # fora da grade
                   {"tipo": "sintonia", "codigo": None, "video": "abcdefghijk"}):  # só em erro_player
            with self.assertRaises(EventoInvalido, msg=kw):
                self.ev(**kw)
        # sem a lista de vídeos da grade o campo nunca é aceito
        with self.assertRaises(EventoInvalido):
            validar(json.dumps({"tipo": "erro_player", "canal": "musica", "plataforma": "site", "idioma": "pt-BR",
                                "codigo": 150, "video": "abcdefghijk"}).encode(), CANAIS)

    def test_agregados_publicos_e_moderacao(self):
        with tempfile.TemporaryDirectory() as d:
            b = Banco(os.path.join(d, "a.db"))
            for _ in range(3):
                b.registrar(self.ev(video="abcdefghijk"), T0)
            b.registrar(self.ev(codigo=900), T0)
            b.registrar(self.ev(canal="cantigas", codigo=100, video="zzzzzzzzzzz"), T0 - 2 * 86400)  # fora das 24 h
            self.assertEqual(b.erros_24h(T0 + 60), {"musica": 4})
            self.assertEqual(b.videos_com_erro(dias=7, minimo=3, agora=T0), [("musica", "abcdefghijk", 3)])
            self.assertEqual(b.videos_com_erro(dias=7, minimo=1, agora=T0)[-1], ("cantigas", "zzzzzzzzzzz", 1))
            # retenção curta da tabela por vídeo (30 dias); agregados seguem 13 meses
            b.limpar(T0 + 31 * 86400)
            self.assertEqual(b.videos_com_erro(dias=60, minimo=1, agora=T0 + 31 * 86400), [])
            self.assertEqual(b.contagem("erro_player", dias=60, agora=T0 + 31 * 86400), 5)
            colunas = {r[1] for r in sqlite3.connect(os.path.join(d, "a.db")).execute("pragma table_info(erros_video_hora)")}
            self.assertEqual(colunas, {"hora", "canal", "video", "codigo", "n"})  # nada de IP/UA/cliente
            b.fechar()


class CanaisDuasGrades(unittest.TestCase):
    def test_videos_das_grades_pt_e_es(self):
        from painel.servico import Canais
        with tempfile.TemporaryDirectory() as d:
            pt, es = os.path.join(d, "pt.json"), os.path.join(d, "es.json")
            with open(pt, "w") as f:
                json.dump({"canais": [{"id": "musica", "episodios": [{"videoId": "abcdefghijk"}],
                                       "live": {"videoId": "LIVE_000001"}}]}, f)
            with open(es, "w") as f:
                json.dump({"canais": [{"id": "es-musica", "episodios": [{"videoId": "zzzzzzzzzzz"}]}]}, f)
            c = Canais(f"{pt}:{es}")
            self.assertEqual(c.ids(), {"musica", "es-musica"})
            self.assertEqual(c.videos(), {"musica": {"abcdefghijk", "LIVE_000001"}, "es-musica": {"zzzzzzzzzzz"}})
            ev = validar(json.dumps({"tipo": "erro_player", "canal": "es-musica", "plataforma": "site", "idioma": "es",
                                     "codigo": 150, "video": "zzzzzzzzzzz"}).encode(), c.ids(), c.videos())
            self.assertEqual(ev["video"], "zzzzzzzzzzz")
