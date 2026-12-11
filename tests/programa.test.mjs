import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { programasDaGrade, proximaExibicao, programasNaJanela } from '../js/programa-logica.js';
import { paginaPrograma } from '../scripts/programa-paginas.mjs';
import { linkPrograma } from '../js/compartilhar-texto.js';

const H = 3600_000;
const ep = (videoId, h, extra = {}) => ({ videoId, titulo: `T ${videoId}`, canal: `Criador ${videoId}`, duracao: h * 3600, ...extra });
const grade = { epoca: '2026-01-01T00:00:00Z', canais: [
  { id: 'a', numero: 100, nome: 'A', categoria: 'kids', episodios: [ep('AAAAAAAAAAA', 1), ep('BBBBBBBBBBB', 2), ep('quebrado', 1)] },
  { id: 'b', numero: 200, nome: 'B', categoria: 'tech', deslocamento: 1800, episodios: [ep('BBBBBBBBBBB', 1), ep('CCCCCCCCCCC', 1), ep('XXXXXXXXXXX', 1, { embeddable: false })] },
  { id: 'live', numero: 300, nome: 'L', categoria: 'tech', live: { noAr: true, videoId: 'LLLLLLLLLLL' }, episodios: [ep('DDDDDDDDDDD', 1)] },
] };
const E = Date.parse(grade.epoca);

test('programasDaGrade: só vídeos válidos, sem live, juntando canais', () => {
  const m = programasDaGrade(grade);
  assert.deepEqual([...m.keys()].sort(), ['AAAAAAAAAAA', 'BBBBBBBBBBB', 'CCCCCCCCCCC'], 'canal em live fica de fora');
  assert.deepEqual(m.get('BBBBBBBBBBB').canais, ['a', 'b']);
  assert.equal(m.get('AAAAAAAAAAA').criador, 'Criador AAAAAAAAAAA');
});

test('proximaExibicao: passando agora vence; senão o início mais cedo; respeita deslocamento e ciclo', () => {
  // canal a: ciclo de 4 h (A 0-1, B 1-3, quebrado 3-4). canal b: ciclo de 2 h deslocado 30 min (B 0:30-1:30, C 1:30-2:30).
  assert.deepEqual(proximaExibicao(grade, 'AAAAAAAAAAA', E + 0.5 * H), { canalId: 'a', inicio: E, fim: E + H, agora: true });
  assert.deepEqual(proximaExibicao(grade, 'AAAAAAAAAAA', E + 1.5 * H), { canalId: 'a', inicio: E + 4 * H, fim: E + 5 * H, agora: false });
  const b = proximaExibicao(grade, 'BBBBBBBBBBB', E + 0.1 * H); // a começa 1:00; b começa 0:30
  assert.deepEqual(b, { canalId: 'b', inicio: E + 0.5 * H, fim: E + 1.5 * H, agora: false });
  assert.equal(proximaExibicao(grade, 'BBBBBBBBBBB', E + 1.2 * H).canalId, 'b', 'passando agora em b (0:30-1:30)');
  assert.equal(proximaExibicao(grade, 'DDDDDDDDDDD', E), null, 'canal em live: sem horário');
  assert.equal(proximaExibicao(grade, 'ZZZZZZZZZZZ', E), null);
  assert.equal(proximaExibicao({ canais: [] }, 'AAAAAAAAAAA', E), null);
});

test('paginaPrograma: og/canonical/miniatura, botão para o canal, CSP sem inline, escape; ES', () => {
  const p = { videoId: 'BBBBBBBBBBB', titulo: 'Um <b>"show"</b>', criador: 'Fulano & Cia', canais: ['a', 'b'] };
  const canais = { a: { id: 'a', numero: 100, nome: 'A' }, b: { id: 'b', numero: 200, nome: 'B' } };
  const h = paginaPrograma({ programa: p, canais, base: 'https://ex.test/', idioma: 'pt-BR', css: ['css/app.css', 'css/programa.css'], js: 'js/programa.js' });
  assert.match(h, /<link rel="canonical" href="https:\/\/ex.test\/p\/BBBBBBBBBBB\/">/);
  assert.match(h, /property="og:image" content="https:\/\/i.ytimg.com\/vi\/BBBBBBBBBBB\/hqdefault.jpg"/);
  assert.match(h, /property="og:type" content="video.other"/);
  assert.match(h, /Um &lt;b&gt;&quot;show&quot;&lt;\/b&gt;/); assert.doesNotMatch(h, /<b>"show"/);
  assert.match(h, /href="\/\?canal=a"/);
  assert.match(h, /<script type="module" src="\/js\/programa.js"><\/script>/);
  assert.doesNotMatch(h, /unsafe-inline|<script>|style="/);
  assert.doesNotMatch(h, /<iframe|youtube.com\/embed/, 'sem player embutido');
  assert.match(h, /data-canais="a b"/);
  const es = paginaPrograma({ programa: p, canais, base: 'https://ex.test', idioma: 'es', css: ['css/app.css'], js: 'js/programa.js' });
  assert.match(es, /<html lang="es">/); assert.match(es, /https:\/\/ex.test\/es\/p\/BBBBBBBBBBB\//); assert.match(es, /href="\/\?lang=es&amp;canal=a"/);
  assert.match(es, /Ver en el canal/);
});

test('linkPrograma', () => {
  assert.equal(linkPrograma('https://ex.test/', 'BBBBBBBBBBB'), 'https://ex.test/p/BBBBBBBBBBB/');
  assert.equal(linkPrograma('https://ex.test', 'BBBBBBBBBBB', 'es'), 'https://ex.test/es/p/BBBBBBBBBBB/');
});

test('gerar-programas: só a grade atual, remove páginas antigas, não toca no resto', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const g = path.join(d, 'grade.json'); fs.writeFileSync(g, JSON.stringify(grade));
  fs.mkdirSync(path.join(d, 'site/p/VELHOVELHO1'), { recursive: true }); fs.writeFileSync(path.join(d, 'site/p/VELHOVELHO1/index.html'), 'x');
  fs.mkdirSync(path.join(d, 'site/c/a'), { recursive: true }); fs.writeFileSync(path.join(d, 'site/c/a/index.html'), 'canal');
  const rodar = (...a) => execFileSync(process.execPath, ['scripts/gerar-programas.mjs', '--grade', g, '--destino', path.join(d, 'site'), '--base', 'https://ex.test', ...a], { encoding: 'utf8' });
  assert.match(rodar(), /programas: 3 páginas/);
  assert.deepEqual(fs.readdirSync(path.join(d, 'site/p')).sort(), ['AAAAAAAAAAA', 'BBBBBBBBBBB', 'CCCCCCCCCCC']);
  assert.ok(fs.existsSync(path.join(d, 'site/c/a/index.html')), '/c/ intacto');
  rodar('--idioma', 'es');
  assert.ok(fs.existsSync(path.join(d, 'site/es/p/AAAAAAAAAAA/index.html')));
  assert.equal(fs.readdirSync(path.join(d, 'site/p')).length, 3, 'ES não apaga PT');
  fs.rmSync(d, { recursive: true });
});

test('programasNaJanela: só o que passa nos próximos N dias (inclui o que está no ar)', () => {
  // canal z: ciclo de 5 dias (Z1 2 dias, Z2 2 dias, Z3 1 dia), começa na época.
  const g = { epoca: '2026-01-01T00:00:00Z', canais: [
    { id: 'z', numero: 1, nome: 'Z', categoria: 'tech', episodios: [ep('Z1111111111', 48), ep('Z2222222222', 48), ep('Z3333333333', 24)] },
    { id: 'live', numero: 2, nome: 'L', categoria: 'tech', live: { noAr: true, videoId: 'LLLLLLLLLLL' }, episodios: [ep('DDDDDDDDDDD', 1)] },
  ] };
  const ids = (agora, dias) => [...programasNaJanela(g, agora, dias).keys()].sort();
  assert.deepEqual(ids(E + H, 3), ['Z1111111111', 'Z2222222222'], 'Z1 no ar, Z2 em 47h; Z3 só em 4 dias');
  assert.deepEqual(ids(E + H, 1), ['Z1111111111']);
  assert.deepEqual(ids(E + 3 * 24 * H, 3), ['Z1111111111', 'Z2222222222', 'Z3333333333'], 'virada do ciclo volta a Z1');
  const p = programasNaJanela(g, E + H, 3).get('Z2222222222');
  assert.deepEqual(p.canais, ['z']);
  assert.equal(p.titulo, 'T Z2222222222');
  assert.equal(programasNaJanela({}, E, 3).size, 0);
});

test('gerar-programas --dias: só gera a janela e remove os que saíram dela', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-janela-'));
  const g = path.join(d, 'g.json');
  fs.writeFileSync(g, JSON.stringify({ epoca: '2026-01-01T00:00:00Z', canais: [
    { id: 'z', numero: 1, nome: 'Z', categoria: 'tech', episodios: [ep('Z1111111111', 48), ep('Z2222222222', 48), ep('Z3333333333', 24)] }] }));
  const rodar = (...a) => execFileSync(process.execPath, ['scripts/gerar-programas.mjs', '--grade', g, '--destino', path.join(d, 'site'), '--base', 'https://ex.test', ...a], { encoding: 'utf8' });
  fs.mkdirSync(path.join(d, 'site/p/Z3333333333'), { recursive: true });
  assert.match(rodar('--agora', '2026-01-01T01:00:00Z'), /programas: 2 páginas .*1 antigas removidas/);
  assert.deepEqual(fs.readdirSync(path.join(d, 'site/p')).sort(), ['Z1111111111', 'Z2222222222']);
  rodar('--agora', '2026-01-01T01:00:00Z', '--dias', '1');
  assert.deepEqual(fs.readdirSync(path.join(d, 'site/p')), ['Z1111111111']);
  fs.rmSync(d, { recursive: true });
});
