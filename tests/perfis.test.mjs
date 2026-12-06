// Item 40 — perfis kids: faixa etária, tempo diário (relógio falso), hora de dormir, PIN (hash + bloqueio), armazenamento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FAIXAS, MAX_PERFIS, IDADES_PADRAO, canalPermitido, canaisDoPerfil, chaveDia, novoPerfil, validarPerfil,
  Relogio, estadoPerfil, dormindo, hashPin, pinValido, Tentativas, Loja,
} from '../js/perfis.js';
import { filtrarCanaisKids } from '../js/kids.js';

const ler = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const quebrado = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('cheio'); }, removeItem() { throw new Error('x'); } };

test('faixa etária: sobreposição; canal sem faixa = 4+', () => {
  assert.deepEqual(Object.keys(FAIXAS), ['0-3', '4-6', '7-9', '10-12']);
  assert.deepEqual(IDADES_PADRAO, [4, 12]);
  const bebe = { idades: [0, 6] }, geral = {}, maiores = { idades: [7, 12] };
  assert.ok(canalPermitido(bebe, '0-3')); assert.ok(canalPermitido(bebe, '4-6')); assert.ok(!canalPermitido(bebe, '7-9'));
  assert.ok(!canalPermitido(geral, '0-3'), 'sem faixa não aparece para 0–3'); assert.ok(canalPermitido(geral, '10-12'));
  assert.ok(!canalPermitido(maiores, '4-6')); assert.ok(canalPermitido(maiores, '7-9'));
  const canais = [{ id: 'a', numero: 100, idades: [0, 6] }, { id: 'b', numero: 101 }, { id: 'c', numero: 102, idades: [7, 12] }];
  assert.deepEqual(canaisDoPerfil(canais, { faixa: '0-3' }).map((c) => c.id), ['a']);
  assert.deepEqual(canaisDoPerfil(canais, { faixa: '7-9' }).map((c) => c.id), ['b', 'c']);
  assert.deepEqual(canaisDoPerfil(canais, null).map((c) => c.id), ['a', 'b', 'c'], 'sem perfil: todos os kids');
  // nenhum canal na faixa (ex.: ES 10–12): cai para os canais de crianças menores, nunca para os de maiores
  const so = [{ id: 'bebe', idades: [0, 5] }, { id: 'meio', idades: [2, 8] }];
  assert.deepEqual(canaisDoPerfil(so, { faixa: '10-12' }).map((c) => c.id), ['bebe', 'meio']);
  assert.deepEqual(canaisDoPerfil([{ id: 'velho', idades: [10, 12] }], { faixa: '0-3' }).map((c) => c.id), [], 'menor nunca vê conteúdo de maior');
});

test('grades PT e ES: todo canal kids tem faixa válida e cada faixa vê pelo menos 1 canal', () => {
  for (const arq of ['data/fontes.json', 'data/fontes-es.json', 'data/grade.json', 'data/grade-es.json']) {
    const kids = filtrarCanaisKids(ler(arq).canais);
    for (const c of kids) {
      assert.ok(Array.isArray(c.idades) && c.idades.length === 2 && c.idades[0] <= c.idades[1] && c.idades[0] >= 0 && c.idades[1] <= 12, `${arq} ${c.id}`);
    }
    for (const f of Object.keys(FAIXAS)) assert.ok(canaisDoPerfil(kids, { faixa: f }).length >= 1, `${arq}: faixa ${f} sem canal`);
  }
  const doc = fs.readFileSync(new URL('../docs/faixas-etarias.md', import.meta.url), 'utf8');
  for (const arq of ['data/fontes.json', 'data/fontes-es.json']) for (const c of filtrarCanaisKids(ler(arq).canais)) assert.ok(doc.includes(c.id), `doc sem ${c.id}`);
});

test('perfil: validação, até 4, avatar e faixa obrigatórios, defaults', () => {
  assert.equal(MAX_PERFIS, 4);
  const p = novoPerfil({ nome: '  Lia ', avatar: 'foguete', faixa: '4-6' });
  assert.equal(p.nome, 'Lia'); assert.equal(p.limiteMin, null); assert.equal(p.dormir, null); assert.equal(p.acordar, '07:00');
  assert.match(p.id, /^p[a-z0-9]+$/);
  assert.deepEqual(validarPerfil({ ...p, nome: '' }), ['nome']);
  assert.deepEqual(validarPerfil({ ...p, nome: 'x'.repeat(21) }), ['nome']);
  assert.deepEqual(validarPerfil({ ...p, faixa: '13-15' }), ['faixa']);
  assert.deepEqual(validarPerfil({ ...p, limiteMin: 45 }), ['limiteMin']);
  assert.deepEqual(validarPerfil({ ...p, dormir: '25:00' }), ['dormir']);
  assert.deepEqual(validarPerfil({ ...p, limiteMin: 60, dormir: '20:30' }), []);
});

test('chave do dia é local (meia-noite local zera o tempo)', () => {
  assert.equal(chaveDia(new Date(2026, 11, 6, 23, 59)), '2026-12-06');
  assert.equal(chaveDia(new Date(2026, 11, 7, 0, 1)), '2026-12-07');
});

test('relógio: conta só tempo tocando, por perfil e por dia, com relógio falso', () => {
  let agora = new Date(2026, 11, 6, 9, 0).getTime();
  const st = mem(); const r = new Relogio({ storage: st, agora: () => agora });
  const assistir = (min) => { for (let i = 0; i < min; i++) { agora += 60_000; r.marcar(); } }; // o app marca a cada 15 s
  r.tocar('p1'); assistir(10); r.pausar();
  agora += 30 * 60_000; // pausado: não conta
  assert.equal(r.usadoMs('p1'), 10 * 60_000);
  r.tocar('p1'); assistir(5);
  assert.equal(r.usadoMs('p1'), 15 * 60_000);
  assert.equal(new Relogio({ storage: st, agora: () => agora }).usadoMs('p1'), 15 * 60_000, 'persistido');
  assert.equal(r.usadoMs('p2'), 0, 'outro perfil');
  r.pausar(); agora = new Date(2026, 11, 7, 8, 0).getTime();
  assert.equal(r.usadoMs('p1'), 0, 'zera no dia seguinte');
  r.estender('p1', 15); assert.equal(r.extraMs('p1'), 15 * 60_000);
  agora = new Date(2026, 11, 8, 8, 0).getTime(); assert.equal(r.extraMs('p1'), 0, 'extensão vale só hoje');
  // salto de relógio para trás ou intervalo enorme (aparelho dormiu): no máximo 1 min por marcação
  r.tocar('p1'); agora -= 60_000; r.marcar(); assert.equal(r.usadoMs('p1'), 0);
  agora += 3 * 3600_000; r.marcar(); assert.equal(r.usadoMs('p1'), 60_000);
  assert.doesNotThrow(() => new Relogio({ storage: quebrado, agora: () => agora }).tocar('p1'));
});

test('hora de dormir: janela que cruza a meia-noite e desligada', () => {
  const p = { dormir: '20:00', acordar: '07:00' };
  assert.ok(!dormindo(p, new Date(2026, 11, 6, 19, 59)));
  assert.ok(dormindo(p, new Date(2026, 11, 6, 20, 0)));
  assert.ok(dormindo(p, new Date(2026, 11, 7, 3, 0)));
  assert.ok(!dormindo(p, new Date(2026, 11, 7, 7, 0)));
  assert.ok(!dormindo({ dormir: null, acordar: '07:00' }, new Date(2026, 11, 6, 23, 0)));
  assert.ok(dormindo({ dormir: '13:00', acordar: '15:00' }, new Date(2026, 11, 6, 14, 0)), 'soneca sem cruzar a meia-noite');
});

test('estado do perfil: ok → aviso (5 min) → esgotado; dormir tem prioridade; sem limite', () => {
  const tarde = new Date(2026, 11, 6, 15, 0);
  const p = { limiteMin: 30, dormir: '20:00', acordar: '07:00' };
  assert.deepEqual(estadoPerfil(p, 10 * 60_000, 0, tarde), { estado: 'ok', restanteMs: 20 * 60_000 });
  assert.equal(estadoPerfil(p, 26 * 60_000, 0, tarde).estado, 'aviso');
  assert.equal(estadoPerfil(p, 30 * 60_000, 0, tarde).estado, 'esgotado');
  assert.equal(estadoPerfil(p, 30 * 60_000, 15 * 60_000, tarde).estado, 'ok', 'extensão');
  assert.equal(estadoPerfil(p, 0, 0, new Date(2026, 11, 6, 21, 0)).estado, 'dormir');
  assert.equal(estadoPerfil({ limiteMin: null, dormir: null }, 999 * 60_000, 0, tarde).estado, 'ok');
  assert.equal(estadoPerfil(null, 999 * 60_000, 0, tarde).estado, 'ok', 'sem perfil: sem limites');
});

test('PIN: 4 dígitos, hash com sal (nunca o PIN em claro)', async () => {
  assert.ok(pinValido('0420')); for (const x of ['123', '12345', 'abcd', '12 4', '']) assert.ok(!pinValido(x), x);
  const h1 = await hashPin('1234', 'sal-a'), h2 = await hashPin('1234', 'sal-b');
  assert.match(h1, /^[0-9a-f]{64}$/); assert.notEqual(h1, h2); assert.equal(h1, await hashPin('1234', 'sal-a'));
  const st = mem(); const loja = new Loja(st);
  await loja.definirPin('1234');
  assert.ok(![...st.m.values()].some((v) => v.includes('1234')), 'PIN não fica em claro');
  assert.ok(loja.temPin()); assert.ok(await loja.conferirPin('1234')); assert.ok(!(await loja.conferirPin('4321')));
});

test('PIN: bloqueio progressivo (5 erros → 1 min, +5 → 5 min), persistido, zera ao acertar', () => {
  let agora = 1_000_000; const st = mem(); const t = new Tentativas({ storage: st, agora: () => agora });
  for (let i = 0; i < 4; i++) t.erro();
  assert.equal(t.bloqueadoMs(), 0);
  t.erro(); assert.equal(t.bloqueadoMs(), 60_000);
  agora += 60_000; assert.equal(t.bloqueadoMs(), 0);
  assert.equal(new Tentativas({ storage: st, agora: () => agora }).erros(), 5, 'persistido');
  for (let i = 0; i < 5; i++) t.erro();
  assert.equal(t.bloqueadoMs(), 5 * 60_000);
  agora += 5 * 60_000; t.acerto(); assert.equal(t.erros(), 0); assert.equal(t.bloqueadoMs(), 0);
});

test('loja: perfis até 4, perfil ativo, redefinir apaga tudo, storage quebrado não derruba', async () => {
  const st = mem(); const loja = new Loja(st);
  for (const n of ['A', 'B', 'C', 'D']) loja.salvarPerfil(novoPerfil({ nome: n, avatar: 'estrela', faixa: '4-6' }));
  assert.throws(() => loja.salvarPerfil(novoPerfil({ nome: 'E', avatar: 'estrela', faixa: '4-6' })), /4/);
  const [a] = loja.perfis(); loja.ativar(a.id); assert.equal(loja.ativo().id, a.id);
  loja.salvarPerfil({ ...a, nome: 'Ana' }); assert.equal(loja.perfis().length, 4); assert.equal(loja.ativo().nome, 'Ana');
  loja.removerPerfil(a.id); assert.equal(loja.ativo(), null);
  await loja.definirPin('9999'); loja.redefinir();
  assert.equal(loja.perfis().length, 0); assert.ok(!loja.temPin());
  const q = new Loja(quebrado); assert.deepEqual(q.perfis(), []); assert.equal(q.ativo(), null); assert.ok(!q.temPin());
});
