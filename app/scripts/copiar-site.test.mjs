import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ajustarCsp, ajustarConfig, injetarDiagnostico, copiarSite } from './copiar-site.mjs';

const S = 'https://exemplo.test';
const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('CSP ganha a origem do servidor em connect-src e img-src, sem unsafe-inline', () => {
  const h = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; connect-src 'self'; style-src 'self'">`;
  const r = ajustarCsp(h, S);
  assert.match(r, /connect-src 'self' https:\/\/exemplo\.test;/);
  assert.match(r, /img-src 'self' data: https:\/\/exemplo\.test;/);
  assert.doesNotMatch(r, /unsafe-inline/);
});

test('config aponta a grade para o servidor e mantém o resto', () => {
  const c = JSON.parse(ajustarConfig('{"contato":{"email":"x"}}', S));
  assert.equal(c.grade, `${S}/data/grade.json`);
  assert.equal(c.gradeReserva, 'data/grade.json');
  assert.deepEqual(c.grades, { 'pt-BR': `${S}/data/grade.json`, es: `${S}/data/grade-es.json`, en: `${S}/data/grade-en.json` }, 'item 37: grades ES/EN do servidor');
  assert.deepEqual(c.gradesReserva, { 'pt-BR': 'data/grade.json', es: 'data/grade-es.json', en: 'data/grade-en.json' });
  assert.equal(c.audiencia, `${S}/api/evento`);
  assert.equal(c.anuncios, `${S}/api/anuncios`);
  assert.equal(c.contato.email, 'x');
});

test('diagnóstico entra antes de app.js, uma vez só', () => {
  const h = '<script type="module" src="js/app.js"></script>';
  const r = injetarDiagnostico(injetarDiagnostico(h));
  assert.equal(r.match(/diagnostico/g).length, 1);
  const b = injetarDiagnostico('<script type="module" src="js/app-6C4NZGAT.js"></script>');
  assert.match(b, /diagnostico\.js"><\/script>\n<script type="module" src="js\/app-6C4NZGAT\.js">/, 'também com o nome com hash do build');
});

test('cópia real: sem docs/tests/scripts/deploy, de data só a grade, com index e diagnóstico', async () => {
  const dest = join(await mkdtemp(join(tmpdir(), 'www-')), 'www');
  await copiarSite({ raiz: resolve(APP, '..'), destino: dest, servidor: S });
  const nomes = await readdir(dest);
  for (const n of ['docs', 'tests', 'scripts', 'deploy', 'app', 'node_modules']) assert.ok(!nomes.includes(n), n);
  assert.deepEqual((await readdir(join(dest, 'data'))).sort(), ['grade-en.json', 'grade-es.json', 'grade.json'], 'de data/ só as grades reserva (PT, ES e EN)');
  for (const n of ['index.html', 'js', 'css', 'img', 'nativo', 'config.json', 'sw.js']) assert.ok(nomes.includes(n), n);
  const mapa = JSON.parse(await readFile(join(dest, 'build.json'), 'utf8')).arquivos;
  const saude = await readFile(join(dest, mapa['js/saude.js']), 'utf8');
  assert.match(saude, /exemplo\.test\/data\/status\.json/); assert.match(saude, /exemplo\.test\/data\/status-es\.json/); assert.match(saude, /exemplo\.test\/data\/status-en\.json/);
  assert.match(await readFile(join(dest, mapa['js/app.js']), 'utf8'), /^\/\*! Sintoniza Play — © .*CGRFARINA/, 'bundle de produção, com licença');
  assert.ok(!nomes.some((n) => n.endsWith('.map')), 'sem source maps');
  assert.match(await readFile(join(dest, 'index.html'), 'utf8'), /nativo\/diagnostico\.js/);
});
