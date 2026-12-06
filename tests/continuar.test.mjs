import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escolherCanalInicial, lerUltimo, gravarUltimo } from '../js/continuar.js';
import { escolherAvisos, criarAvisosFavoritos, ID_TIPO } from '../js/nativo/favoritos-nativos.js';

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
const quebrado = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
const canais = [{ id: 'kids', numero: 100, kids: true }, { id: 'curiosos', numero: 101 }, { id: 'dev', numero: 200 }];

test('último canal: grava e lê; storage bloqueado não quebra', () => {
  const st = new Mem(); gravarUltimo(st, 'dev'); assert.equal(lerUltimo(st), 'dev');
  assert.equal(lerUltimo(quebrado), null); assert.doesNotThrow(() => gravarUltimo(quebrado, 'x'));
});

test('abertura: deep link > último canal > padrão (?tv=1 não muda a ordem)', () => {
  const e = (search, ultimo, o = {}) => escolherCanalInicial({ params: new URLSearchParams(search), canais, ultimo, ...o });
  assert.deepEqual(e('?canal=curiosos', 'dev'), { id: 'curiosos', retomado: false });
  assert.deepEqual(e('?tv=1', 'dev'), { id: 'dev', retomado: true });
  assert.deepEqual(e('?tv=1&canal=curiosos', 'dev'), { id: 'curiosos', retomado: false });
  assert.deepEqual(e('', 'dev'), { id: 'dev', retomado: true });
  assert.deepEqual(e('', 'saiu-da-grade'), { id: 'kids', retomado: false });
  assert.deepEqual(e('', null), { id: 'kids', retomado: false });
  assert.deepEqual(e('?canal=nao-existe', 'dev'), { id: 'dev', retomado: true }, 'canal inválido no link não impede retomar');
});

test('modo kids só retoma canal kids', () => {
  const e = (ultimo) => escolherCanalInicial({ params: new URLSearchParams('?modo=kids'), canais, ultimo, modoKids: true });
  assert.deepEqual(e('dev'), { id: 'kids', retomado: false });
  assert.deepEqual(e('kids'), { id: 'kids', retomado: true });
});

// grade sintética: canal com episódios de 1 h a partir da época (meia-noite local)
const H = 3600_000;
const epoca = new Date(2026, 11, 6, 0, 0, 0).getTime();
const eps = (n) => Array.from({ length: n }, (_, i) => ({ videoId: `v${i}`, titulo: `Programa ${i}`, duracao: 3600, canal: 'c' }));
const grade = [{ id: 'a', numero: 1, nome: 'A', episodios: eps(24) }, { id: 'b', numero: 2, nome: 'B', episodios: eps(24) }, { id: 'k', numero: 3, nome: 'K', kids: true, episodios: eps(24) }];

test('avisos: só favoritos, próximas 24 h, 1 por canal a cada 3 h, silêncio 22h–8h, máximo 20', () => {
  const agora = epoca + 9.5 * H; // 9h30
  const av = escolherAvisos({ canais: grade, favoritos: ['a'], epocaMs: epoca, agora });
  assert.ok(av.length > 0 && av.every((a) => a.canalId === 'a'));
  assert.ok(av.every((a) => a.inicio > agora && a.inicio <= agora + 24 * H));
  for (const a of av) { const h = new Date(a.inicio).getHours(); assert.ok(h >= 8 && h < 22, `hora ${h}`); }
  for (let i = 1; i < av.length; i++) assert.ok(av[i].inicio - av[i - 1].inicio >= 3 * H);
  assert.deepEqual(av.map((a) => new Date(a.inicio).getHours()), [10, 13, 16, 19, 8]);
  const muitos = escolherAvisos({ canais: grade, favoritos: ['a', 'b'], epocaMs: epoca, agora, intervaloMs: H, max: 7 });
  assert.equal(muitos.length, 7);
  assert.deepEqual(muitos.map((a) => a.inicio), [...muitos.map((a) => a.inicio)].sort((x, y) => x - y));
});

test('avisos: kids nunca, live ignorado, favorito fora da grade ignorado, sem favoritos = nada', () => {
  const agora = epoca + 9.5 * H;
  assert.deepEqual(escolherAvisos({ canais: grade, favoritos: ['k', 'sumiu'], epocaMs: epoca, agora }), []);
  const live = [{ id: 'l', numero: 9, nome: 'L', live: { noAr: true, videoId: 'x' }, episodios: eps(2) }];
  assert.deepEqual(escolherAvisos({ canais: live, favoritos: ['l'], epocaMs: epoca, agora }), []);
  assert.deepEqual(escolherAvisos({ canais: grade, favoritos: [], epocaMs: epoca, agora }), []);
});

function falso(respostas = {}) {
  const chamadas = [], ouvintes = {};
  return { chamadas, ouvintes, addListener: (ev, fn) => { ouvintes[ev] = fn; },
    ...Object.fromEntries(['requestPermissions', 'schedule', 'cancel', 'getPending'].map((m) => [m, async (...a) => { chamadas.push([m, ...a]); return typeof respostas[m] === 'function' ? respostas[m](...a) : respostas[m]; }])) };
}
const t = (k, v) => (v ? `${k}:${JSON.stringify(v)}` : k);

test('agendador: navegador no-op; app cancela os de favorito pendentes e agenda sem duplicar', async () => {
  const web = criarAvisosFavoritos(null, { t, sintonizar() {}, canais: () => grade });
  assert.equal(web.disponivel, false); await web.sincronizar({ ligado: true, favoritos: ['a'], epocaMs: epoca });

  const pend = { notifications: [{ id: 5, extra: { tipo: ID_TIPO } }, { id: 6, extra: { lembrete: 'x' } }] };
  const ln = falso({ getPending: pend, requestPermissions: { display: 'granted' } });
  const abertos = [];
  const av = criarAvisosFavoritos(ln, { t, sintonizar: (id) => abertos.push(id), canais: () => grade });
  assert.equal(await av.pedirPermissao(), true);
  await av.sincronizar({ ligado: true, favoritos: ['a'], epocaMs: epoca, agora: epoca + 9.5 * H });
  const nomes = ln.chamadas.map((c) => c[0]);
  assert.deepEqual(nomes, ['requestPermissions', 'getPending', 'cancel', 'schedule']);
  assert.deepEqual(ln.chamadas[2][1], { notifications: [{ id: 5 }] }, 'só cancela os de favorito (lembretes ficam)');
  const ns = ln.chamadas[3][1].notifications;
  assert.equal(ns.length, 5); assert.equal(new Set(ns.map((n) => n.id)).size, 5);
  assert.equal(ns[0].extra.tipo, ID_TIPO); assert.equal(ns[0].extra.url, 'sintoniza://canal/1');
  // desligar: só cancela
  ln.chamadas.length = 0; pend.notifications = ns.map((n) => ({ id: n.id, extra: n.extra }));
  await av.sincronizar({ ligado: false, favoritos: ['a'], epocaMs: epoca, agora: epoca + 9.5 * H });
  assert.deepEqual(ln.chamadas.map((c) => c[0]), ['getPending', 'cancel']);
  // toque na notificação de favorito abre o canal (pelo link, links.js); outras são ignoradas aqui
  ln.ouvintes.localNotificationActionPerformed({ notification: { extra: { tipo: ID_TIPO, url: 'sintoniza://canal/2' } } });
  ln.ouvintes.localNotificationActionPerformed({ notification: { extra: { canalId: 'a' } } });
  assert.deepEqual(abertos, ['b']);
});
