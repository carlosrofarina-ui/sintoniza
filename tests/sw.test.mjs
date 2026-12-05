// Lógica do service worker, cobertura da casca e decisão do aviso de nova versão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { decidir } from '../js/atualizacao.js';

const RAIZ = path.resolve(import.meta.dirname, '..');
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

function carregarSW() {
  const ouvintes = {};
  const ctx = { self: { addEventListener: (n, f) => { ouvintes[n] = f; } }, location: { origin: 'https://x' }, URL, Request: class { constructor(u) { this.url = u; } } };
  vm.runInNewContext(ler('sw.js') + '\n;globalThis.estrategia = estrategia; globalThis.VERSAO = VERSAO;', ctx);
  return { ...ctx, ouvintes };
}

test('estratégia: navegação e HTML vão à rede primeiro (nunca casca velha)', () => {
  const { estrategia } = carregarSW();
  assert.equal(estrategia('/', 'navigate'), 'rede');
  assert.equal(estrategia('/index.html', 'no-cors'), 'rede');
  assert.equal(estrategia('/saude.html', 'cors'), 'rede');
  assert.equal(estrategia('/qualquer', 'navigate'), 'rede');
});

test('estratégia: grade, i18n e config são rede primeiro; JS/CSS revalidam; fontes/imagens cache', () => {
  const { estrategia } = carregarSW();
  assert.equal(estrategia('/data/grade.json'), 'rede');
  assert.equal(estrategia('/i18n/es.json'), 'rede');
  assert.equal(estrategia('/config.json'), 'rede');
  assert.equal(estrategia('/js/app.js'), 'swr');
  assert.equal(estrategia('/js/recursos/zapping.js'), 'swr');
  assert.equal(estrategia('/css/recursos/zapping.css'), 'swr');
  assert.equal(estrategia('/fonts/manrope-latin-wght-normal.woff2'), 'cache');
  assert.equal(estrategia('/img/icone.svg'), 'cache');
});

test('sw.js do repositório tem marcadores de carimbo e registra install/activate/fetch', () => {
  const sw = ler('sw.js');
  assert.match(sw, /^const VERSAO = .*\/\/ @carimbo:versao$/m);
  assert.match(sw, /^const CASCA = .*\/\/ @carimbo:casca$/m);
  const { ouvintes } = carregarSW();
  for (const ev of ['install', 'activate', 'fetch']) assert.ok(ouvintes[ev], ev);
  assert.match(sw, /skipWaiting\(\)/); assert.match(sw, /clients\.claim\(\)/);
});

// Rastreia tudo o que a página carrega: <link>/<script> do index.html, imports JS recursivos e url() do CSS.
function dependencias() {
  const vistos = new Set();
  const fila = [];
  const add = (rel) => { rel = path.posix.normalize(rel); if (!vistos.has(rel)) { vistos.add(rel); fila.push(rel); } };
  for (const m of ler('index.html').matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"#:]+)(?:#[^"]*)?"/g)) add(m[1]);
  while (fila.length) {
    const rel = fila.shift();
    if (!fs.existsSync(path.join(RAIZ, rel))) continue;
    const dir = path.posix.dirname(rel);
    if (rel.endsWith('.js')) for (const m of ler(rel).matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) add(path.posix.join(dir, m[1]));
    if (rel.endsWith('.css')) for (const m of ler(rel).matchAll(/url\(["']?([^"')#:%]+)["']?\)/g)) add(path.posix.join(dir, m[1]));
  }
  return [...vistos];
}

test('toda dependência de index.html/app.js existe e entra na casca gerada pelo carimbo', () => {
  const deps = dependencias();
  assert.ok(deps.includes('js/app.js') && deps.includes('js/recursos/zapping.js') && deps.includes('css/recursos/foco-lembretes.css'));
  assert.ok(deps.some((d) => d.startsWith('fonts/')), 'fontes do CSS rastreadas');
  const casca = JSON.parse(execFileSync('python3', ['-c',
    'import json,sys; from pathlib import Path; sys.path.insert(0,"scripts"); import carimbar_sw as c; print(json.dumps(c.listar_casca(Path("."))))'], { cwd: RAIZ, encoding: 'utf8' }));
  const { estrategia } = carregarSW();
  const faltando = deps.filter((d) => !fs.existsSync(path.join(RAIZ, d)) || (estrategia('/' + d) !== 'rede' && !casca.includes(d)));
  assert.deepEqual(faltando, [], 'arquivos fora da casca/estratégia');
});

test('aviso de nova versão: só quando havia SW antes; recarrega sozinho só com a aba oculta', () => {
  assert.equal(decidir({ tinhaControlador: false, oculto: false, jaAvisou: false }), 'nada');
  assert.equal(decidir({ tinhaControlador: true, oculto: false, jaAvisou: false }), 'avisar');
  assert.equal(decidir({ tinhaControlador: true, oculto: true, jaAvisou: false }), 'recarregar');
  assert.equal(decidir({ tinhaControlador: true, oculto: false, jaAvisou: true }), 'nada');
});

test('i18n: chaves do aviso em pt-BR e es', () => {
  for (const l of ['pt-BR', 'es']) {
    const d = JSON.parse(ler(`i18n/${l}.json`)).atualizacao;
    for (const k of ['disponivel', 'atualizar', 'depois']) assert.ok(d?.[k], `${l}.atualizacao.${k}`);
  }
});
