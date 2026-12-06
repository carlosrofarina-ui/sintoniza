// recurso:na-tv — Playwright: botão "Na TV" na barra (fora do player), painel com QR (SVG próprio) e link do YouTube
// com tempo; oculto no kids e no modo TV; ES; axe 0 claro/escuro (desktop e celular), CSP 0, player-limpo.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-na-tv.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { sobreposicoes } from '../scripts/player-limpo.mjs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const DESK = { viewport: { width: 1280, height: 900 } };
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function abrir(opts, url, bypassCSP = false) {
  const ctx = await b.newContext({ locale: 'pt-BR', colorScheme: 'dark', bypassCSP, ...opts });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.route('**/api/**', (r) => r.fulfill({ status: 204 }));
  await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !/^—?$/.test(document.getElementById('ep-titulo')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(500);
  return { ctx, p, erros };
}
const csp = (nome, erros) => {
  const c = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  const o = erros.filter((e) => !/youtube|ERR_|net::|Failed to load resource|Permissions policy|compute-pressure/i.test(e) && !c.includes(e));
  relatar(`${nome} CSP`, String(c.length), !c.length); relatar(`${nome} console`, o.join(' / ') || 'sem erros', !o.length);
};

for (const [nome, opts] of [['desktop', DESK], ['celular', CEL]]) {
  const { ctx, p, erros } = await abrir(opts, '?canal=dev');
  const naBarra = await p.evaluate(() => { const bt = document.getElementById('na-tv'); return !!bt && !!bt.closest('.barra-ctrl') && !bt.closest('.tela-video'); });
  relatar(`${nome}: botão na barra, fora do player`, String(naBarra), naBarra && (await p.isVisible('#na-tv')));
  await p.click('#na-tv'); await p.waitForTimeout(200);
  relatar(`${nome}: painel abre`, await p.getAttribute('#na-tv', 'aria-expanded'), (await p.isVisible('#natv-painel')) && (await p.getAttribute('#na-tv', 'aria-expanded')) === 'true');
  const qr = await p.evaluate(() => { const s = document.querySelector('.natv-qr'); return s && { rotulo: s.getAttribute('aria-label'), vb: s.getAttribute('viewBox'), d: s.querySelector('path')?.getAttribute('d')?.length ?? 0 }; });
  relatar(`${nome}: QR SVG com o link do modo TV`, qr?.rotulo, /canal=dev&tv=1$/.test(qr?.rotulo ?? '') && qr.d > 500);
  const link = await p.getAttribute('.natv-link', 'href');
  relatar(`${nome}: link texto = link do QR`, link, (qr?.rotulo ?? '').endsWith(link ?? '###'));
  const yt = await p.getAttribute('.natv-yt', 'href'); const vid = await p.evaluate(() => document.querySelector('.natv-yt')?.href);
  relatar(`${nome}: YouTube com vídeo atual e tempo`, yt, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}(&t=\d+s)?$/.test(yt ?? '') && (await p.getAttribute('.natv-yt', 'target')) === '_blank' && !!vid);
  await p.locator('#natv-painel').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/na-tv-${nome}.png` });
  await p.keyboard.press('Escape');
  relatar(`${nome}: Esc fecha e devolve o foco`, await p.evaluate(() => document.activeElement?.id), !(await p.isVisible('#natv-painel')) && (await p.evaluate(() => document.activeElement?.id)) === 'na-tv');
  csp(nome, erros);
  await ctx.close();
}
// axe claro/escuro + player-limpo com o painel aberto
for (const [nome, opts] of [['desktop', DESK], ['celular', CEL]]) for (const scheme of ['light', 'dark']) {
  const { ctx, p } = await abrir({ ...opts, colorScheme: scheme }, '?canal=dev', true);
  await p.click('#na-tv'); await p.waitForTimeout(200);
  const sob = await sobreposicoes(p);
  relatar(`${nome} ${scheme} player-limpo`, sob.join(', ') || 'nada sobre o iframe', !sob.length);
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(`${nome} ${scheme} axe`, v.join(' | ') || '0 violações', !v.length);
  await ctx.close();
}
// oculto no kids e no modo TV
for (const [nome, url] of [['kids', '?modo=kids'], ['modo TV', '?tv=1&canal=dev']]) {
  const { ctx, p } = await abrir(DESK, url);
  const r = await p.evaluate(() => ({ botao: !!document.getElementById('na-tv'), visivel: !!document.getElementById('na-tv')?.getClientRects().length }));
  relatar(`${nome}: sem "Na TV"`, JSON.stringify(r), !r.visivel);
  await ctx.close();
}
// ES
{
  const { ctx, p } = await abrir({ ...DESK, locale: 'es' }, '?lang=es');
  await p.click('#na-tv'); await p.waitForTimeout(200);
  relatar('ES', `${await p.getAttribute('#na-tv', 'aria-label')} | ${await p.textContent('#natv-titulo')}`, (await p.getAttribute('#na-tv', 'aria-label')) === 'Ver en la TV' && /lang=es&canal=/.test(await p.getAttribute('.natv-link', 'href')));
  await ctx.close();
}
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
