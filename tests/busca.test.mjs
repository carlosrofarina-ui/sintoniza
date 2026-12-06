import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizar, construirIndice, buscar } from '../js/busca-indice.js';

test('normalizar: sem acento, minúsculas, pontuação vira espaço', () => {
  assert.equal(normalizar('  Ciência & Universo!  '), 'ciencia universo');
  assert.equal(normalizar('ÁRVORE—Pão'), 'arvore pao');
  assert.equal(normalizar(null), '');
});

const H = 3600_000, EPOCA = Date.UTC(2026, 0, 1);
const canais = [
  { id: 'dev', numero: 200, nome: 'Dev & Código', categoria: 'tech', episodios: [
    { videoId: 'a', titulo: 'Café com Código', canal: 'Fábio Akita', duracao: 1800 },
    { videoId: 'b', titulo: 'Rust na prática', canal: 'Código Fonte TV', duracao: 1800 }] },
  { id: 'kids', numero: 100, nome: 'Turminha', categoria: 'kids', episodios: [
    { videoId: 'c', titulo: 'Peppa Pig — Ciência na escola', canal: 'Peppa', duracao: 3600 }] },
  { id: 'lofi', numero: 400, nome: 'Lo-fi & Foco', categoria: 'musica', live: { noAr: true, videoId: 'L', titulo: 'lofi hip hop radio', canal: 'Lofi Girl' }, episodios: [] },
];
const cats = { tech: 'Tecnologia', kids: 'Infantil', musica: 'Música' };
const agora = EPOCA + 10 * H + 15 * 60_000; // 10:15 → "Café" (10:00–10:30) no ar em dev
const idx = construirIndice({ canais, epocaMs: EPOCA, de: agora, ate: agora + 24 * H, categoria: (c) => cats[c] });

test('índice: um programa por canal+vídeo, na próxima ocorrência (ou a que está no ar)', () => {
  const cafe = idx.programas.filter((p) => p.titulo === 'Café com Código');
  assert.equal(cafe.length, 1);
  assert.equal(cafe[0].inicio, EPOCA + 10 * H); // no ar agora
  const rust = idx.programas.find((p) => p.titulo === 'Rust na prática');
  assert.equal(rust.inicio, EPOCA + 10.5 * H);
  assert.ok(idx.programas.some((p) => p.live && p.canalId === 'lofi'));
});

test('busca por número exato do canal vem primeiro', () => {
  const r = buscar(idx, '200', agora);
  assert.equal(r.canais[0].id, 'dev');
});

test('busca por nome sem acento e por categoria traduzida', () => {
  assert.equal(buscar(idx, 'codigo', agora).canais[0].id, 'dev');
  assert.deepEqual(buscar(idx, 'infantil', agora).canais.map((c) => c.id), ['kids']);
});

test('busca em título e criador, com termos em qualquer ordem (E)', () => {
  const r = buscar(idx, 'akita cafe', agora);
  assert.deepEqual(r.programas.map((p) => p.titulo), ['Café com Código']);
  assert.equal(buscar(idx, 'rust', agora).programas[0].canalId, 'dev');
  assert.equal(buscar(idx, 'akita rust', agora).programas.length, 0);
});

test('estado do programa: agora / ao vivo / mais tarde, e no ar vem antes', () => {
  const r = buscar(idx, 'codigo', agora); // "Café com Código" (título) e "Rust" (criador Código Fonte TV)
  assert.equal(r.programas[0].titulo, 'Café com Código');
  assert.equal(r.programas[0].estado, 'agora');
  assert.equal(r.programas[1].estado, 'depois');
  assert.equal(buscar(idx, 'lofi radio', agora).programas[0].estado, 'aovivo');
});

test('consulta curta/vazia não lista tudo; limites por grupo', () => {
  assert.deepEqual(buscar(idx, ' ', agora), { canais: [], programas: [] });
  const r = buscar(idx, 'c', agora, { maxCanais: 1, maxProgramas: 1 });
  assert.ok(r.canais.length <= 1 && r.programas.length <= 1);
});

test('grade real: índice e 200 buscas rápidos (sem travar)', () => {
  const g = JSON.parse(fs.readFileSync(new URL('../data/grade.json', import.meta.url)));
  const ep = Date.parse(g.epoca);
  // melhor de 3 medições: tira o ruído de máquina carregada (CI/VPS) sem afrouxar o orçamento real
  let ix, indiceMs = Infinity, buscaMs = Infinity;
  for (let r = 0; r < 3; r++) {
    const t0 = performance.now();
    ix = construirIndice({ canais: g.canais, epocaMs: ep, de: Date.now(), ate: Date.now() + 72 * H, categoria: (c) => c });
    const t1 = performance.now();
    for (let i = 0; i < 200; i++) buscar(ix, ['pe', 'ciencia', 'music', 'como fazer', '402'][i % 5], Date.now());
    indiceMs = Math.min(indiceMs, t1 - t0); buscaMs = Math.min(buscaMs, (performance.now() - t1) / 200);
  }
  assert.ok(ix.programas.length > 300, `${ix.programas.length} programas`);
  assert.ok(indiceMs < 400, `índice em ${Math.round(indiceMs)} ms`);
  assert.ok(buscaMs < 16, `busca em ${buscaMs.toFixed(2)} ms (orçamento: 1 quadro)`);
});
