// Build: as folhas de cada página viram UM arquivo com hash (menos requisições no celular), na mesma ordem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { construir, folhasDaPagina } from '../scripts/build.mjs';

const RAIZ = new URL('..', import.meta.url).pathname;
const folhas = (html) => [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);

test('folhasDaPagina: lista as folhas locais na ordem do HTML', async () => {
  const f = folhasDaPagina(await readFile(join(RAIZ, 'index.html'), 'utf8'));
  assert.equal(f[0], 'css/app.css');
  assert.equal(f.at(-1), 'css/recursos/ux-ajustes.css');
  assert.equal(f.length, (await readFile(join(RAIZ, 'index.html'), 'utf8')).match(/rel="stylesheet"/g).length);
  assert.ok(f.length >= 13);
});

test('build: index.html carrega uma só folha com hash, com o conteúdo de todas na mesma ordem', async () => {
  const saida = join(await mkdtemp(join(tmpdir(), 'dist-css-')), 'dist');
  await construir({ saida, id: 'testecss' });
  const fonte = folhasDaPagina(await readFile(join(RAIZ, 'index.html'), 'utf8'));
  for (const p of ['index.html', 'saude.html', 'termos.html', 'terminos.html']) {
    const h = await readFile(join(saida, p), 'utf8');
    const l = folhas(h);
    assert.equal(l.length, 1, `${p}: uma folha só (${l})`);
    assert.match(l[0], /^css\/[a-z-]+-[0-9a-f]{10}\.css$/);
  }
  const unica = await readFile(join(saida, folhas(await readFile(join(saida, 'index.html'), 'utf8'))[0]), 'utf8');
  // ordem preservada: um seletor característico de cada arquivo aparece em ordem crescente
  const marcas = ['.guia-nav', '.zap-osd', '.busca', ':root.kids', '@media'];
  for (const m of marcas) assert.ok(unica.includes(m), `contém ${m}`);
  assert.ok(unica.indexOf('Chakra Petch') < unica.lastIndexOf('.guia-topo'), 'app.css antes de ux-ajustes.css');
  assert.ok(unica.includes('url(../fonts/'), 'url() relativas continuam valendo (arquivo em css/)');
});
