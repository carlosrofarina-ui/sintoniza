// Item 37 — grade em espanhol: Playwright com locale es-CO/es-AR/es-MX abrindo na grade ES (sem ?lang), ?lang
// vencendo o navegador, troca manual persistida, kids ES só canais kids, páginas legais ES; axe AA claro/escuro,
// CSP 0, console limpo, player-limpo. Capturas: home ES celular/desktop, guia ES, kids ES.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-grade-es.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { sobreposicoes } from '../scripts/player-limpo.mjs';

const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const ler = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const ES = ler('data/grade-es.json').canais, PT = ler('data/grade.json').canais;
const idsES = new Set(ES.map((c) => c.id)), kidsES = ES.filter((c) => c.kids).map((c) => c.id).sort();

const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const DESK = { viewport: { width: 1440, height: 900 } };
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
// O iframe do YouTube loga violações de Permissions-Policy de terceiros (ex.: compute-pressure): não são do site.
const TERCEIROS = /youtube|ERR_|net::|Failed to load resource|Permissions policy/i;

async function abrir(ctxOpts, url, { bypassCSP = false, ctx: ctxExistente } = {}) {
  const ctx = ctxExistente ?? await b.newContext({ colorScheme: 'dark', bypassCSP, ...ctxOpts });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(1200);
  return { ctx, p, erros };
}
const dial = (p) => p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
function conferirErros(nome, erros) {
  const csp = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  const outros = erros.filter((e) => !TERCEIROS.test(e) && !csp.includes(e));
  relatar(`${nome} CSP`, `${csp.length}`, !csp.length);
  relatar(`${nome} console`, outros.join(' / ') || 'sem erros', !outros.length);
}
async function axeEPlayer(nome, ctxOpts, url) {
  for (const colorScheme of ['dark', 'light']) {
    const { ctx, p } = await abrir({ ...ctxOpts, colorScheme }, url, { bypassCSP: true });
    const sob = await sobreposicoes(p);
    relatar(`${nome} ${colorScheme} player-limpo`, sob.join(', ') || 'nada sobre o iframe', !sob.length);
    await p.addScriptTag({ content: axeSrc });
    const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
      .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
    relatar(`${nome} ${colorScheme} axe`, v.join(' | ') || '0 violações', !v.length);
    await ctx.close();
  }
}
// Espera dois quadros depois de rolar: a captura não pega linhas do guia ainda sem pintar.
const assentar = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 300)))));

// ---------- es-CO / es-AR / es-MX abrem na grade ES, sem ?lang ----------
for (const [locale, vp, shot] of [['es-CO', DESK, 'home-es-desktop'], ['es-AR', CEL, 'home-es-celular'], ['es-MX', DESK, null]]) {
  const { ctx, p, erros } = await abrir({ ...vp, locale }, '');
  const ids = await dial(p);
  relatar(`${locale} grade ES`, `${ids.length} canais`, ids.length === ES.length && ids.every((id) => idsES.has(id)));
  relatar(`${locale} <html lang>`, await p.getAttribute('html', 'lang'), (await p.getAttribute('html', 'lang')) === 'es');
  relatar(`${locale} título`, await p.title(), /TV en vivo/.test(await p.title()));
  const txt = await p.textContent('body');
  relatar(`${locale} sem português na interface`, 'Guía/Ver ahora', /Guía de programación/.test(txt) && !/Guia de programação|Assistir agora|Ocultar guia\b/.test(txt));
  relatar(`${locale} seletor`, await p.inputValue('#idioma'), (await p.inputValue('#idioma')) === 'es');
  relatar(`${locale} link legal`, await p.getAttribute('.rodape-links a[data-href-es="privacidad.html"]', 'href'),
    (await p.getAttribute('.rodape-links a[data-href-es="privacidad.html"]', 'href')) === 'privacidad.html');
  conferirErros(locale, erros);
  if (shot) { await assentar(p); await p.screenshot({ path: `${OUT}/${shot}.png` }); }
  if (locale === 'es-CO') {
    await p.locator('#guia').scrollIntoViewIfNeeded(); await assentar(p);
    await p.locator('#guia').screenshot({ path: `${OUT}/guia-es.png` });
  }
  await ctx.close();
}

// ---------- ?lang vence o navegador; troca manual persiste ----------
{
  const { ctx, p } = await abrir({ ...DESK, locale: 'es-CO' }, '?lang=pt-BR');
  const ids = await dial(p);
  relatar('?lang=pt-BR em es-CO', `${ids.length} canais PT`, ids.length === PT.length && !ids.some((id) => idsES.has(id)));
  await ctx.close();
}
{
  const ctx = await b.newContext({ ...DESK, locale: 'pt-BR', colorScheme: 'dark' });
  const { p } = await abrir({}, '', { ctx });
  relatar('pt-BR abre em PT', await p.inputValue('#idioma'), (await p.inputValue('#idioma')) === 'pt-BR' && !(await dial(p)).some((id) => idsES.has(id)));
  await Promise.all([p.waitForURL(/lang=es/), p.selectOption('#idioma', 'es')]);
  await p.waitForSelector('.dial-botao', { state: 'attached' }); await p.waitForTimeout(800);
  relatar('troca manual → grade ES', (await dial(p)).length, (await dial(p)).every((id) => idsES.has(id)));
  const { p: p2 } = await abrir({}, '', { ctx }); // mesma origem, sem ?lang: idioma salvo
  relatar('idioma salvo persiste sem ?lang', await p2.inputValue('#idioma'), (await p2.inputValue('#idioma')) === 'es' && (await dial(p2)).every((id) => idsES.has(id)));
  await ctx.close();
}

// ---------- kids ES: só canais kids da grade ES ----------
{
  const { ctx, p, erros } = await abrir({ ...CEL, locale: 'es-MX' }, '?modo=kids');
  const ids = (await dial(p)).sort();
  relatar('kids ES só canais kids', ids.join(','), JSON.stringify(ids) === JSON.stringify(kidsES));
  conferirErros('kids ES', erros);
  await p.locator('#guia').scrollIntoViewIfNeeded(); await assentar(p);
  await p.screenshot({ path: `${OUT}/kids-es-celular.png` });
  await ctx.close();
}

// ---------- páginas legais em ES ----------
for (const pag of ['privacidad.html', 'terminos.html']) {
  const ctx = await b.newContext({ ...DESK, locale: 'es-AR', colorScheme: 'light' });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await p.goto(BASE + pag, { waitUntil: 'networkidle' });
  relatar(`${pag} lang`, await p.getAttribute('html', 'lang'), (await p.getAttribute('html', 'lang')) === 'es');
  relatar(`${pag} voltar`, await p.getAttribute('.topo-legal .botao', 'href'), (await p.getAttribute('.topo-legal .botao', 'href')) === './?lang=es');
  conferirErros(pag, erros);
  await ctx.close();
  const ctxA = await b.newContext({ ...DESK, locale: 'es-AR', colorScheme: 'light', bypassCSP: true }); // axe é injetado inline
  const pa = await ctxA.newPage(); await pa.goto(BASE + pag, { waitUntil: 'networkidle' });
  await pa.addScriptTag({ content: axeSrc });
  const v = await pa.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => x.id));
  relatar(`${pag} axe`, v.join(',') || '0 violações', !v.length);
  await ctxA.close();
}

// ---------- axe AA + player-limpo (claro/escuro) ----------
await axeEPlayer('home ES desktop', { ...DESK, locale: 'es-CO' }, '');
await axeEPlayer('home ES celular', { ...CEL, locale: 'es-AR' }, '');
await axeEPlayer('kids ES', { ...CEL, locale: 'es-MX' }, '?modo=kids');

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
