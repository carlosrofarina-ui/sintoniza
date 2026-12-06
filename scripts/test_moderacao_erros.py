import json
import os
import tempfile
import unittest
from datetime import datetime, timezone

import moderacao_erros as me
from painel.coletor import Banco

T0 = datetime(2026, 12, 6, 14, 30, tzinfo=timezone.utc).timestamp()
H = 3600


def ev(canal, video, codigo=150):
    return {"tipo": "erro_player", "canal": canal, "plataforma": "app", "idioma": "pt-BR", "codigo": codigo, "video": video}


class Candidatos(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.TemporaryDirectory()
        self.db = os.path.join(self.d.name, "audiencia.db")
        self.b = Banco(self.db)

    def tearDown(self):
        self.b.fechar(); self.d.cleanup()

    def reg(self, video, horas, n=1, codigo=150, canal="cantigas"):
        for h in horas:
            for _ in range(n):
                self.b.registrar(ev(canal, video, codigo), T0 - h * H)

    def test_exige_minimo_e_horas_distintas(self):
        self.reg("AAAAAAAAAAA", [0, 1, 2], n=2)    # 6 erros em 3 horas → sai
        self.reg("BBBBBBBBBBB", [0], n=20)         # 20 erros numa hora só (1 aparelho ruim) → fica
        self.reg("CCCCCCCCCCC", [0, 1, 2, 3])      # 4 erros < mínimo 5 → fica
        self.reg("DDDDDDDDDDD", [0, 1, 2], n=2, codigo=900)  # travou (rede) não conta
        self.reg("EEEEEEEEEEE", [25, 26, 27], n=3) # fora da janela de 24 h
        c = me.candidatos(self.db, T0)
        self.assertEqual(set(c), {"AAAAAAAAAAA"})
        self.assertEqual(c["AAAAAAAAAAA"], {"canal": "cantigas", "erros": 6, "horas": 3, "codigos": [150]})

    def test_codigos_100_101_150_somam(self):
        self.reg("AAAAAAAAAAA", [0], n=2, codigo=100)
        self.reg("AAAAAAAAAAA", [1], n=2, codigo=101)
        self.reg("AAAAAAAAAAA", [2], n=1, codigo=150)
        self.assertEqual(me.candidatos(self.db, T0)["AAAAAAAAAAA"]["codigos"], [100, 101, 150])

    def test_banco_ausente_ou_sem_tabela_nao_quebra(self):
        self.assertEqual(me.candidatos(os.path.join(self.d.name, "nao.db"), T0), {})
        vazio = os.path.join(self.d.name, "vazio.db")
        open(vazio, "w").close()
        self.assertEqual(me.candidatos(vazio, T0), {})

    def test_leitura_nao_escreve_no_banco(self):
        self.reg("AAAAAAAAAAA", [0, 1, 2], n=2)
        antes = os.path.getmtime(self.db)
        me.candidatos(self.db, T0)
        self.assertEqual(os.path.getmtime(self.db), antes)


class Estado(unittest.TestCase):
    C = {"AAAAAAAAAAA": {"canal": "cantigas", "erros": 6, "horas": 3, "codigos": [150]}}

    def test_bloqueia_com_validade_e_expira(self):
        e = me.atualizar({}, self.C, T0)
        b = e["bloqueados"]["AAAAAAAAAAA"]
        self.assertEqual((b["canal"], b["erros"]), ("cantigas", 6))
        self.assertEqual(me.bloqueados(e, T0), {"AAAAAAAAAAA": "erros do player (150): 6 em 3 h"})
        self.assertEqual(me.bloqueados(e, T0 + me.VALIDADE_DIAS * 86400 + 1), {}, "volta a ser testado depois de 7 dias")
        e2 = me.atualizar(e, {}, T0 + me.VALIDADE_DIAS * 86400 + 1)
        self.assertEqual(e2["bloqueados"], {}, "entrada vencida é limpa")

    def test_continua_errando_renova(self):
        e = me.atualizar({}, self.C, T0)
        e = me.atualizar(e, self.C, T0 + 3 * 86400)
        self.assertIn("AAAAAAAAAAA", me.bloqueados(e, T0 + 9 * 86400), "renovado: vale 7 dias a partir do último erro")

    def test_liberar_reverte_e_protege(self):
        e = me.atualizar({}, self.C, T0)
        e = me.liberar(e, "AAAAAAAAAAA", T0)
        self.assertEqual(me.bloqueados(e, T0), {})
        e = me.atualizar(e, self.C, T0 + 3600)  # ainda com erros: não volta a bloquear enquanto liberado
        self.assertEqual(me.bloqueados(e, T0 + 3600), {})
        e = me.atualizar(e, self.C, T0 + me.VALIDADE_DIAS * 86400 + 1)  # liberação venceu e segue errando
        self.assertIn("AAAAAAAAAAA", me.bloqueados(e, T0 + me.VALIDADE_DIAS * 86400 + 1))

    def test_arquivo_atomico_e_ilegivel_vira_vazio(self):
        with tempfile.TemporaryDirectory() as d:
            arq = os.path.join(d, "moderacao-erros.json")
            self.assertEqual(me.ler(arq), {})
            me.gravar(arq, me.atualizar({}, self.C, T0))
            self.assertIn("AAAAAAAAAAA", json.load(open(arq))["bloqueados"])
            open(arq, "w").write("{quebrado")
            self.assertEqual(me.ler(arq), {})


class Ferramenta(unittest.TestCase):
    def test_listar_e_liberar(self):
        import moderar
        with tempfile.TemporaryDirectory() as d:
            arq = os.path.join(d, "e.json")
            me.gravar(arq, me.atualizar({}, Estado.C, T0))
            saida = []
            self.assertEqual(moderar.main(["erros", "--estado", arq], out=saida.append, agora=T0), 0)
            self.assertIn("AAAAAAAAAAA  cantigas", saida[0])
            self.assertEqual(moderar.main(["liberar-erros", "https://youtu.be/AAAAAAAAAAA", "--estado", arq],
                                          out=saida.append, agora=T0), 0)
            self.assertEqual(me.bloqueados(me.ler(arq), T0), {})
            self.assertEqual(moderar.main(["liberar-erros", "x", "--estado", arq], out=saida.append, agora=T0), 2)


class Sistemico(unittest.TestCase):
    def test_canal_inteiro_com_erro_nao_e_removido(self):
        grade = {"canais": [{"id": "cantigas", "episodios": [{"videoId": f"v{i:010d}"} for i in range(10)]},
                            {"id": "kids", "episodios": [{"videoId": f"k{i:010d}"} for i in range(20)]}]}
        vig = {f"v{i:010d}": "x" for i in range(8)}  # 8 de 10: sistêmico
        vig["k0000000001"] = "x"                     # 1 de 20: é do vídeo
        aplicar, susp = me.conter_sistemico(vig, grade)
        self.assertEqual(aplicar, {"k0000000001": "x"})
        self.assertEqual(susp, {"cantigas": 8})

    def test_poucos_videos_passam(self):
        grade = {"canais": [{"id": "c", "episodios": [{"videoId": f"v{i:010d}"} for i in range(5)]}]}
        aplicar, susp = me.conter_sistemico({"v0000000001": "x", "v0000000002": "x", "v0000000003": "x"}, grade)
        self.assertEqual((len(aplicar), susp), (3, {}))  # até 3 sempre podem sair
