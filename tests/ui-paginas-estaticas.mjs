// Páginas estáticas (status, privacidade, termos, criadores) em PT, ES e EN (terms/privacy): rodapé e "voltar" no idioma escolhido,
// creadores.html em espanhol, tema claro/escuro (axe AA 0), CSP 0.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-paginas-estaticas.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const RODAPE_ES = { saude: 'saude.html?lang=es', priv: 'privacidad.html', termos: 'terminos.html', criadores: 'creadores.html' };
const RODAPE_EN = ['saude.html?lang=en', 'privacy.html', 'terms.html', 'creators.html'];
const hrefs = (p) => p.$$eval('.rodape-links a', (as) => as.map((a) => a.getAttribute('href')));

async function abrir(url, { scheme = 'light', salvo = null, bypassCSP = false, vp = { width: 1280, height: 900 } } = {}) {
  const ctx = await b.newContext({ locale: 'pt-BR', colorScheme: scheme, bypassCSP, viewport: vp });
  if (salvo) await ctx.addInitScript((v) => localStorage.setItem('sintoniza:idioma', v), salvo);
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.route('**/api/**', (r) => r.fulfill({ status: 404 }));
  await p.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(300);
  return { ctx, p, erros };
}

// creadores.html: espanhol, contato, responsável, rodapé ES, sem CSP
{
  const { ctx, p, erros } = await abrir('creadores.html');
  const txt = await p.textContent('main');
  relatar('creadores: ES + responsável + contato', await p.textContent('h1'),
    (await p.getAttribute('html', 'lang')) === 'es' && /CGRFARINA SERVIÇOS/.test(txt) && /56\.307\.067\/0001-04/.test(txt)
    && (await p.locator('main a[href="mailto:fbaixar@gmail.com"]').count()) >= 2 && /Pedir que quitemos tu canal/.test(txt));
  relatar('creadores: rodapé ES', (await hrefs(p)).join(' '), (await hrefs(p)).join(' ') === Object.values(RODAPE_ES).join(' '));
  relatar('creadores: voltar à TV em ES', await p.getAttribute('.topo-legal .botao', 'href'), (await p.getAttribute('.topo-legal .botao', 'href')) === './?lang=es');
  relatar('creadores: CSP/console', erros.join(' / ') || '0', !erros.filter((e) => !/404|Failed to load resource/.test(e)).length);
  await ctx.close();
}

// páginas PT: com idioma ES salvo (escolhido no site), rodapé e "voltar" vão para ES; sem, ficam em PT
for (const pag of ['criadores.html', 'privacidade.html', 'termos.html']) {
  for (const salvo of [null, 'es']) {
    const { ctx, p } = await abrir(pag, { salvo });
    const h = await hrefs(p);
    const esperado = salvo ? Object.values(RODAPE_ES) : ['saude.html', 'privacidade.html', 'termos.html', 'criadores.html'];
    relatar(`${pag} idioma ${salvo ?? 'pt'}: rodapé`, h.join(' '), h.join(' ') === esperado.join(' '));
    if (salvo) relatar(`${pag} ES: voltar`, await p.getAttribute('.topo-legal .botao', 'href'), (await p.getAttribute('.topo-legal .botao', 'href')) === './?lang=es');
    await ctx.close();
  }
}
// ES estáticas: rodapé todo em ES
for (const pag of ['privacidad.html', 'terminos.html']) {
  const { ctx, p } = await abrir(pag);
  relatar(`${pag}: rodapé ES`, (await hrefs(p)).join(' '), (await hrefs(p)).join(' ') === Object.values(RODAPE_ES).join(' '));
  await ctx.close();
}
// EN: terms.html/privacy.html com rodapé, voltar e contato em EN; PT com idioma EN salvo aponta para EN
for (const pag of ['privacy.html', 'terms.html', 'creators.html']) {
  const { ctx, p, erros } = await abrir(pag);
  relatar(`${pag}: rodapé EN`, (await hrefs(p)).join(' '), (await hrefs(p)).join(' ') === RODAPE_EN.join(' '));
  relatar(`${pag}: lang/voltar`, `${await p.getAttribute('html', 'lang')} ${await p.getAttribute('.topo-legal .botao', 'href')}`, (await p.getAttribute('html', 'lang')) === 'en' && (await p.getAttribute('.topo-legal .botao', 'href')) === './?lang=en');
  const txt = await p.textContent('main');
  relatar(`${pag}: CGRFARINA/CNPJ/contato/rascunho`, '', /CGRFARINA SERVIÇOS/.test(txt) && /56\.307\.067\/0001-04/.test(txt) && !/CONTATO_EMAIL/.test(txt) && /lawyer/.test(txt));
  relatar(`${pag}: CSP/console`, erros.join(' / ') || '0', !erros.filter((e) => !/404|Failed to load resource/.test(e)).length);
  await ctx.close();
}
for (const pag of ['privacidade.html', 'termos.html', 'criadores.html']) {
  const { ctx, p } = await abrir(pag, { salvo: 'en' });
  const h = await hrefs(p);
  relatar(`${pag} idioma en: rodapé`, h.join(' '), h.join(' ') === RODAPE_EN.join(' '));
  await ctx.close();
}
{
  const { ctx, p } = await abrir('?lang=en');
  await p.waitForSelector('.rodape-links a[data-href-en="privacy.html"]').catch(() => {});
  const priv = await p.getAttribute('.rodape-links a[data-href-en="privacy.html"]', 'href'), cons = await p.getAttribute('.consentimento-acoes a', 'href');
  relatar('home EN: rodapé e consentimento', `${priv} | ${cons}`, priv === 'privacy.html' && cons === 'privacy.html');
  await ctx.close();
}
// status: idioma salvo também vale
{
  const { ctx, p } = await abrir('saude.html', { salvo: 'es' });
  await p.waitForSelector('#linhas tr').catch(() => {});
  relatar('saude com idioma ES salvo', `${await p.getAttribute('html', 'lang')} | ${await p.textContent('h1')}`, (await p.getAttribute('html', 'lang')) === 'es' && (await p.textContent('h1')) === 'Estado de los canales');
  await ctx.close();
}
// home: link "Para creadores" no rodapé em ES
{
  const { ctx, p } = await abrir('?lang=es');
  relatar('home ES: rodapé', await p.getAttribute('.rodape-links a[data-href-es="creadores.html"]', 'href'), (await p.getAttribute('.rodape-links a[data-href-es="creadores.html"]', 'href')) === 'creadores.html');
  await ctx.close();
}
// axe AA claro/escuro + tema salvo respeitado
for (const pag of ['creadores.html', 'criadores.html', 'privacidad.html', 'terminos.html', 'privacy.html', 'terms.html', 'creators.html', 'saude.html?lang=es']) {
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await abrir(pag, { scheme, bypassCSP: true, vp: { width: 390, height: 844 } });
    await p.addScriptTag({ content: axeSrc });
    const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`));
    relatar(`${pag} ${scheme} axe`, v.join(' | ') || '0 violações', !v.length);
    if (pag === 'creadores.html') await p.screenshot({ path: `${OUT}/creadores-390-${scheme}.png`, fullPage: true });
    await ctx.close();
  }
}
{
  const ctx = await b.newContext({ colorScheme: 'light' }); await ctx.addInitScript(() => localStorage.setItem('sintoniza:tema', 'escuro'));
  const p = await ctx.newPage(); await p.goto(BASE + 'creadores.html');
  relatar('tema salvo (escuro) vale em creadores', await p.getAttribute('html', 'data-tema'), (await p.getAttribute('html', 'data-tema')) === 'escuro');
  await ctx.close();
}
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
