// Página 404 (404.html; no ar via deploy/caddy/404.caddy): PT padrão, ES/EN por ?lang e pelo Accept-Language,
// links da TV no idioma, teclado (pular → links, foco visível) e D-pad (setas movem entre os links),
// axe AA 0 claro/escuro, CSP 0 (sem inline), player-limpo (não há player nem anúncio).
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-404.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };

async function abrir(url, { locale = 'pt-BR', scheme = 'dark', bypassCSP = false, vp = { width: 1280, height: 900 } } = {}) {
  const ctx = await b.newContext({ locale, colorScheme: scheme, bypassCSP, viewport: vp, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  return { ctx, p, erros };
}
const canais = (p) => p.$$eval('.erro404-canais a', (as) => as.map((a) => a.getAttribute('href')));

for (const [nome, url, locale, lang, titulo, vivo, canal0] of [
  ['PT', '404.html', 'pt-BR', 'pt-BR', 'Esta página saiu do ar', '/', '/?canal=lofi'],
  ['ES ?lang', '404.html?lang=es', 'pt-BR', 'es', 'Esta página salió del aire', '/?lang=es', '/?lang=es&canal=lofi-es'],
  ['EN Accept-Language', '404.html', 'en-US', 'en', 'This page went off the air', '/?lang=en', '/?lang=en&canal=lofi-en'],
]) {
  const { ctx, p, erros } = await abrir(url, { locale });
  relatar(`${nome}: idioma`, await p.getAttribute('html', 'lang'), (await p.getAttribute('html', 'lang')) === lang);
  relatar(`${nome}: título`, await p.textContent('h1'), (await p.textContent('h1')) === titulo);
  relatar(`${nome}: Ao vivo`, await p.getAttribute('.erro404-acoes .botao-forte', 'href'), (await p.getAttribute('.erro404-acoes .botao-forte', 'href')) === vivo);
  relatar(`${nome}: guia`, await p.getAttribute('[data-404="guia"].botao', 'href'), (await p.getAttribute('[data-404="guia"].botao', 'href')) === `${vivo}#guia`);
  const cs = await canais(p);
  relatar(`${nome}: canais`, cs.join(' '), cs.length >= 3 && cs[0] === canal0);
  relatar(`${nome}: CSP/console`, erros.join(' / ') || '0', erros.length === 0);
  await p.screenshot({ path: `${OUT}/404-${lang}.png`, fullPage: true });
  await ctx.close();
}

// teclado: Tab mostra o "pular" e leva aos links; Enter no "Ao vivo" abre a TV
{
  const { ctx, p } = await abrir('404.html');
  await p.keyboard.press('Tab');
  relatar('teclado: pular para o conteúdo', await p.evaluate(() => document.activeElement.className), await p.evaluate(() => document.activeElement.classList.contains('pular')));
  const focos = [];
  for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); focos.push(await p.evaluate(() => document.activeElement.textContent.trim())); }
  relatar('teclado: ordem marca → ao vivo → guia → canal', focos.join(' | '), /SINTONIZA/.test(focos[0]) && focos[1] === 'Assistir ao vivo' && focos[2] === 'Ver o guia de programação' && focos[3] === 'Lo-fi & Foco');
  const contorno = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  relatar('teclado: foco visível', contorno, contorno !== 'none');
  await ctx.close();
}

// controle remoto (D-pad): setas andam entre os links da página
{
  const { ctx, p } = await abrir('404.html?tv=1', { vp: { width: 1920, height: 1080 } });
  await p.focus('.erro404-acoes .botao-forte');
  await p.keyboard.press('ArrowRight');
  const a = await p.evaluate(() => document.activeElement.textContent.trim());
  await p.keyboard.press('ArrowDown');
  const c = await p.evaluate(() => document.activeElement.textContent.trim());
  await p.keyboard.press('ArrowUp');
  const v = await p.evaluate(() => document.activeElement.closest('.erro404-acoes') ? document.activeElement.textContent.trim() : '');
  relatar('D-pad: → guia, ↓ canal, ↑ volta às ações', `${a} | ${c} | ${v}`, a === 'Ver o guia de programação' && c === 'Lo-fi & Foco' && !!v);
  await ctx.close();
}

// axe AA claro/escuro, celular e desktop
for (const scheme of ['light', 'dark']) for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  const { ctx, p } = await abrir('404.html', { scheme, bypassCSP: true, vp });
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(`axe ${scheme} ${vp.width}px`, v.join(' / ') || '0 violações', v.length === 0);
  if (vp.width === 390) await p.screenshot({ path: `${OUT}/404-${scheme}-cel.png`, fullPage: true });
  await ctx.close();
}

// sem player nem anúncios
{
  const { ctx, p } = await abrir('404.html');
  const n = await p.evaluate(() => document.querySelectorAll('iframe, .anuncio, ins.adsbygoogle').length);
  relatar('sem iframe/anúncio', String(n), n === 0);
  await ctx.close();
}

await b.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
