// Build de produção (scripts/build.mjs) e camadas de proteção: bundle com licença/marca, hash nos nomes,
// sem source maps, HTML reescrito sem mudar a CSP; grade pedida com o cabeçalho do cliente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { construir, reescreverHtml, comHash, MARCA, TITULAR, PAGINAS } from '../scripts/build.mjs';
import { carregarGrade, CABECALHO_CLIENTE } from '../js/cache.js';

async function arquivos(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    out.push(...(e.isDirectory() ? await arquivos(p) : [p]));
  }
  return out;
}
const csp = (html) => html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];

test('reescreverHtml: só caminhos locais exatos do mapa', () => {
  const m = { 'js/app.js': 'js/app-AB.js', 'css/app.css': 'css/app-cd.css' };
  const h = '<script type="module" src="js/app.js"></script><link rel="stylesheet" href="css/app.css"><a href="https://x/js/app.js">x</a><script src="js/outro.js"></script>';
  const r = reescreverHtml(h, m);
  assert.match(r, /src="js\/app-AB\.js"/);
  assert.match(r, /href="css\/app-cd\.css"/);
  assert.match(r, /href="https:\/\/x\/js\/app\.js"/, 'URL absoluta intacta');
  assert.match(r, /src="js\/outro\.js"/, 'fora do mapa fica igual');
  assert.equal(comHash('css/recursos/a.css', 'f00'), 'css/recursos/a-f00.css');
});

test('build: dist/ minificado, com hash, licença e marca em todo JS/CSS; sem source maps; CSP igual', async () => {
  const saida = join(await mkdtemp(join(tmpdir(), 'dist-')), 'dist');
  const { mapa, folhas } = await construir({ saida, id: 'teste1' });
  const todos = await arquivos(saida);
  assert.equal(todos.filter((f) => f.endsWith('.map')).length, 0, 'sem source maps');
  const codigo = todos.filter((f) => /\.(js|css)$/.test(f) && !f.endsWith('/sw.js'));
  assert.ok(codigo.length >= 10);
  for (const f of codigo) {
    const c = await readFile(f, 'utf8');
    assert.ok(c.startsWith('/*! Sintoniza Play'), f);
    assert.ok(c.includes(TITULAR) && c.includes(MARCA), f);
  }
  for (const [orig, novo] of Object.entries(mapa)) {
    assert.notEqual(orig, novo);
    assert.match(novo, /-[A-Za-z0-9]{8,10}\.(js|css)$/);
  }
  const app = await readFile(join(saida, mapa['js/app.js']), 'utf8');
  assert.ok(app.includes(`${MARCA}:teste1`), 'marca do build no código executável (dataset.sv)');
  assert.ok(app.split('\n').length < 10, 'minificado');
  for (const p of PAGINAS) {
    const orig = await readFile(new URL(`../${p}`, import.meta.url), 'utf8');
    const html = await readFile(join(saida, p), 'utf8');
    assert.equal(csp(html), csp(orig), `${p}: CSP inalterada`);
    assert.doesNotMatch(csp(html) ?? '', /unsafe-inline/);
    assert.match(html, /<!DOCTYPE html>\n<!-- Sintoniza Play © /);
    for (const [, url] of html.matchAll(/\b(?:src|href)="((?:js|css)\/[^"]+)"/g)) {
      assert.ok(todos.includes(join(saida, url)), `${p} → ${url} existe no dist`);
      assert.ok(Object.values(mapa).includes(url) || Object.values(folhas).includes(url), `${p} → ${url} é o nome com hash`);
    }
  }
  assert.ok(todos.includes(join(saida, 'sw.js')) && todos.includes(join(saida, 'LICENSE')));
  assert.ok(!todos.some((f) => f.endsWith('data/status.json')), 'status vem do servidor');
  const b = JSON.parse(await readFile(join(saida, 'build.json'), 'utf8'));
  assert.equal(b.marca, MARCA);
});

test('build é determinístico (mesmo id → mesmos nomes)', async () => {
  const a = await construir({ saida: join(await mkdtemp(join(tmpdir(), 'd1-')), 'd'), id: 'x' });
  const b = await construir({ saida: join(await mkdtemp(join(tmpdir(), 'd2-')), 'd'), id: 'x' });
  assert.deepEqual(a.mapa, b.mapa);
});

test('grade: GET e HEAD levam o cabeçalho do cliente', async () => {
  const pedidos = [];
  const f = async (url, o) => { pedidos.push(o); return { ok: true, headers: { get: () => 'e1' }, json: async () => ({ canais: [] }) }; };
  const st = new Map(); const storage = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, v) };
  await carregarGrade('data/grade.json', { fetch: f, storage });
  await carregarGrade('data/grade.json', { fetch: f, storage });
  assert.equal(pedidos[0].headers, CABECALHO_CLIENTE);
  assert.equal(pedidos[1].method, 'HEAD');
  assert.equal(pedidos[1].headers, CABECALHO_CLIENTE);
  assert.deepEqual(CABECALHO_CLIENTE, { 'X-Sintoniza-Cliente': 'web-1' });
});
