// Ícones SVG próprios por categoria: um por categoria de todas as grades, traço único, decorativos (aria-hidden),
// cor da categoria com contraste ≥ 3:1 (elemento gráfico, WCAG 1.4.11) no tema claro e no escuro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ICONES, svgCategoria, CATEGORIAS_ICONE } from '../js/icones.js';

const RAIZ = new URL('..', import.meta.url).pathname;
const ler = (f) => readFileSync(RAIZ + f, 'utf8');
const cats = new Set();
for (const f of ['data/grade.json', 'data/grade-es.json', 'data/grade-en.json']) for (const c of JSON.parse(ler(f)).canais) cats.add(c.categoria);

test('toda categoria das grades (PT/ES/EN) e do i18n tem ícone próprio', () => {
  for (const c of cats) assert.ok(ICONES[c], `sem ícone: ${c}`);
  for (const c of Object.keys(JSON.parse(ler('i18n/pt-BR.json')).categorias)) assert.ok(ICONES[c], `sem ícone (i18n): ${c}`);
  assert.deepEqual(CATEGORIAS_ICONE, Object.keys(ICONES));
});

test('ícones distintos, só formas simples (path/circle/rect/line), dentro do 24×24', () => {
  const vistos = new Set();
  for (const [c, formas] of Object.entries(ICONES)) {
    const assinatura = JSON.stringify(formas);
    assert.ok(!vistos.has(assinatura), `${c} repete outro ícone`); vistos.add(assinatura);
    for (const [tag, attrs] of formas) {
      assert.ok(['path', 'circle', 'rect', 'line'].includes(tag), `${c}: ${tag}`);
      for (const v of Object.values(attrs)) assert.doesNotMatch(String(v), /[<>"&]/);
      for (const n of (attrs.d ?? '').match(/-?\d*\.?\d+/g) ?? []) assert.ok(Math.abs(+n) <= 24, `${c}: ${n} fora do grid`);
    }
  }
});

test('svgCategoria (string): decorativo, traço da marca, sem emoji; categoria desconhecida cai no ícone de TV', () => {
  const s = svgCategoria('natureza');
  assert.match(s, /^<svg class="icone-cat" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">/);
  assert.doesNotMatch(s, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  assert.equal(svgCategoria('inexistente'), svgCategoria('tv'));
});

// contraste
const lum = (hex) => { const [r, g, b] = hex.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const vars = (bloco, base = {}) => {
  const v = { ...base };
  for (const m of bloco.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6}|var\(--[\w-]+\))/g)) v[m[1]] = m[2].startsWith('var') ? v[m[2].slice(6, -1)] : m[2];
  return v;
};

test('cor do ícone (--cat-*) com contraste ≥ 3:1 sobre as superfícies do guia, claro e escuro', () => {
  const css = ler('css/app.css');
  const escuro = vars(css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root'))));
  const iClaro = css.indexOf('--cat-kids: #A86F1C');
  const claro = vars(css.slice(css.lastIndexOf('{', iClaro), css.indexOf('}', iClaro)), escuro);
  for (const [tema, v] of [['escuro', escuro], ['claro', claro]]) {
    const fundos = ['fundo', 'superficie-2', 'solido'].map((k) => v[k]);
    assert.ok(fundos.every(Boolean), `${tema}: superfícies ${fundos}`);
    for (const c of cats) for (const f of fundos) {
      const r = contraste(v[`cat-${c}`], f);
      assert.ok(r >= 3, `${tema} ${c} ${v[`cat-${c}`]} sobre ${f}: ${r.toFixed(2)}`);
    }
  }
});

test('página /c/<id>/ leva o ícone da categoria no título (decorativo) e continua sem script executável', async () => {
  const { paginaCanal } = await import('../scripts/compartilhar-paginas.mjs');
  const h = paginaCanal({ canal: { id: 'natureza', numero: 960, nome: 'Natureza', categoria: 'natureza' }, base: 'https://s.io', categoria: 'Natureza', idioma: 'pt-BR' });
  assert.ok(h.includes(`<h1>${svgCategoria('natureza')}Canal 960 Natureza</h1>`));
  assert.doesNotMatch(h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ''), /<script/);
});
