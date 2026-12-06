// recurso:minha-grade — editor no guia (marcar, ↑/↓, arrastar, favoritos), "Só minha grade" em CH±, números,
// guia e D-pad da TV; desligar volta ao normal; PT/ES separados; kids só canais kids; axe AA, CSP, player limpo.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-minha-grade.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { sobreposicoes } from '../scripts/player-limpo.mjs';
import { esperarTransicoes } from '../scripts/axe-estavel.mjs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://127.0.0.1:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const FAKE_YT = `window.YT = { PlayerState: { ENDED: 0, PLAYING: 1 }, Player: class {
  constructor(el, o) { const f = document.createElement('iframe'); f.id = el.id || 'player'; f.src = 'about:blank'; el.replaceWith(f); this.f = f; this.o = o;
    setTimeout(() => { o.events.onReady({ target: this }); o.events.onStateChange({ data: 1 }); }, 10); }
  loadVideoById() { setTimeout(() => this.o.events.onStateChange({ data: 1 }), 5); } cueVideoById() {} getIframe() { return this.f; } mute() {} unMute() {} setVolume() {}
  playVideo() {} pauseVideo() {} stopVideo() {} getCurrentTime() { return 0; } loadModule() {} unloadModule() {} setOption() {} seekTo() {} getPlayerState() { return 1; } } };
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();`;
const b = await chromium.launch();
const canal = (p) => p.evaluate(() => new URL(location.href).searchParams.get('canal'));
const dial = (p) => p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
const guiaN = (p) => p.$eval('#guia-contagem', (e) => e.textContent);

async function abrir({ vp, url = '', extra = {}, cs = 'dark', locale = 'pt-BR', ctx: ctxExistente }) {
  const ctx = ctxExistente ?? await b.newContext({ viewport: vp, locale, colorScheme: cs, ...extra });
  if (!ctxExistente) await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url); await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20_000 }); await p.waitForTimeout(800);
  return { ctx, p, erros };
}
async function verificar(nome, p, erros, ctx) {
  const csp = erros.filter((e) => /Content Security Policy/i.test(e));
  relatar(`${nome} CSP`, `${csp.length} violação(ões) ${csp.join(' / ')}`, !csp.length);
  const pe = erros.filter((e) => e.startsWith('pageerror'));
  relatar(`${nome} sem erro de JS`, pe.join(' / ') || 'nenhum', !pe.length);
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await p.locator('#minha-grade').screenshot({ path: `${OUT}/minha-grade-${nome}.png` }).catch(() => {});
  // axe e player-limpo numa página com bypassCSP (injeção de script), mesmo estado via storage
  const estado = await p.evaluate(() => ({ ...localStorage }));
  const c2 = await b.newContext({ viewport: p.viewportSize(), locale: 'pt-BR', colorScheme: nome.includes('claro') ? 'light' : 'dark', bypassCSP: true, ...(nome.includes('celular') ? { isMobile: true, hasTouch: true } : {}) });
  await c2.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  await c2.addInitScript((s) => { if (!sessionStorage.__ok) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.__ok = 1; } }, estado);
  const q = await c2.newPage();
  await q.goto(p.url()); await q.waitForSelector('.dial-botao', { state: 'attached' }); await q.waitForTimeout(800);
  await q.click('#mg-abrir'); await q.locator('#minha-grade').scrollIntoViewIfNeeded(); await esperarTransicoes(q);
  await q.addScriptTag({ content: axeSrc });
  const v = await q.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target}`));
  relatar(`${nome} axe AA`, v.join(' | ') || '0 violações', !v.length);
  const s = await sobreposicoes(q); relatar(`${nome} nada sobre o iframe`, s.join(', ') || 'limpo', !s.length);
  await c2.close();
}

// ---------- desktop: editor completo + navegação ----------
for (const cs of ['dark', 'light']) {
  const nome = `desktop-${cs === 'dark' ? 'escuro' : 'claro'}`;
  const { ctx, p, erros } = await abrir({ vp: { width: 1280, height: 800 }, url: '?canal=dev', cs });
  const todos = await dial(p);
  await p.click('#mg-abrir');
  relatar(nome, 'painel abre no guia', await p.isVisible('#minha-grade') && (await p.getAttribute('#mg-abrir', 'aria-expanded')) === 'true');
  relatar(nome, '"Só minha grade" desabilitado com a grade vazia', await p.isDisabled('#mg-ligar'));
  for (const id of ['lofi', 'dev', 'ciencia']) await p.click(`#mg-outros [data-id="${id}"]`);
  await p.click('#mg-lista [data-id="ciencia"] .mg-cima'); // ciencia sobe acima de dev
  const foco = await p.evaluate(() => document.activeElement.closest('[data-id]')?.dataset.id);
  relatar(nome, `↑ reordena e mantém o foco no item (${foco})`, foco === 'ciencia');
  const ordem = await p.$$eval('#mg-lista .mg-item', (l) => l.map((x) => x.dataset.id));
  relatar(nome, `ordem ${ordem}`, ordem.join() === 'lofi,ciencia,dev');
  relatar(nome, 'desligado: dial e guia completos', (await dial(p)).length === todos.length);
  await p.click('#mg-ligar');
  relatar(nome, `ligado: dial só a grade (${await dial(p)})`, (await dial(p)).join() === 'lofi,ciencia,dev');
  relatar(nome, `guia só a grade (${await guiaN(p)})`, /\(3\)/.test(await guiaN(p)));
  relatar(nome, 'selo "ligada" no botão', await p.isVisible('.mg-selo'));
  await p.click('#ch-mais'); await p.waitForTimeout(400);
  relatar(nome, `CH+ de dev volta ao 1º da grade: ${await canal(p)}`, (await canal(p)) === 'lofi');
  await p.click('#ch-mais'); await p.waitForTimeout(400);
  relatar(nome, `CH+ segue a ordem da grade: ${await canal(p)}`, (await canal(p)) === 'ciencia');
  await p.click('#ch-menos'); await p.waitForTimeout(400);
  relatar(nome, `CH− volta: ${await canal(p)}`, (await canal(p)) === 'lofi');
  await p.focus('.moldura'); await p.keyboard.type('201'); await p.waitForTimeout(2500);
  relatar(nome, `número fora da grade (201) não sintoniza: ${await canal(p)}`, (await canal(p)) === 'lofi');
  await p.focus('.moldura'); await p.keyboard.type('200'); await p.waitForTimeout(2500);
  relatar(nome, `número da grade (200) sintoniza: ${await canal(p)}`, (await canal(p)) === 'dev');
  // arrastar: dev para o topo
  await p.dragAndDrop('#mg-lista [data-id="dev"]', '#mg-lista [data-id="lofi"]');
  relatar(nome, `arrastar reordena (${await dial(p)})`, (await dial(p))[0] === 'dev');
  await verificar(nome, p, erros, ctx);
  // persistência + tirar o canal atual
  await p.reload(); await p.waitForSelector('.dial-botao', { state: 'attached' }); await p.waitForTimeout(600);
  relatar(nome, `recarregar mantém a grade ligada (${await dial(p)})`, (await dial(p)).join() === 'dev,lofi,ciencia');
  await p.click('#mg-abrir'); await p.click('#mg-lista [data-id="dev"] .mg-tirar'); await p.waitForTimeout(500);
  relatar(nome, `tirar o canal atual troca para a grade: ${await canal(p)}`, (await canal(p)) !== 'dev' && (await dial(p)).length === 2);
  await p.click('#mg-ligar');
  relatar(nome, 'desligar volta ao normal', (await dial(p)).length === todos.length && (await p.getAttribute('#mg-ligar', 'aria-pressed')) === 'false');
  await ctx.close();
}

// ---------- celular: favoritos → grade, toque ----------
{
  const nome = 'celular-escuro';
  const { ctx, p, erros } = await abrir({ vp: { width: 390, height: 844 }, url: '?canal=kids', extra: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
  await p.evaluate(() => localStorage.setItem('sintoniza:favoritos', JSON.stringify(['lofi', 'kids'])));
  await p.reload(); await p.waitForSelector('.dial-botao', { state: 'attached' }); await p.waitForTimeout(600);
  await p.tap('#mg-abrir'); await p.tap('#mg-favoritos');
  relatar(nome, 'adicionar favoritos', (await p.$$eval('#mg-lista .mg-item', (l) => l.map((x) => x.dataset.id))).join() === 'lofi,kids');
  await p.tap('#mg-lista [data-id="kids"] .mg-cima'); await p.tap('#mg-ligar');
  await p.tap('#ch-mais'); await p.waitForTimeout(400);
  relatar(nome, `CH+ por toque segue a grade: ${await canal(p)}`, (await canal(p)) === 'lofi');
  const larg = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  relatar(nome, 'sem rolagem horizontal', larg);
  await verificar(nome, p, erros, ctx);
  await ctx.close();
}

// ---------- TV (?tv=1, D-pad): teclado no editor e ↑/↓ no player ----------
{
  const nome = 'tv-escuro';
  const { ctx, p, erros } = await abrir({ vp: { width: 1920, height: 1080 }, url: '?tv=1&canal=lofi' });
  await p.focus('#mg-abrir'); await p.keyboard.press('Enter');
  relatar(nome, 'Enter no D-pad abre o painel e o foco entra nele', await p.evaluate(() => !!document.activeElement.closest('#minha-grade')));
  for (const id of ['acustico', 'lofi', 'dev']) { await p.focus(`#mg-outros [data-id="${id}"]`); await p.keyboard.press('Enter'); }
  await p.keyboard.press('Enter'); // foco foi para ↑ do recém-adicionado (dev): sobe
  relatar(nome, 'Enter em ↑ reordena pelo controle', (await p.$$eval('#mg-lista .mg-item', (l) => l.map((x) => x.dataset.id))).join() === 'acustico,dev,lofi');
  await p.focus('#mg-ligar'); await p.keyboard.press('Enter');
  await p.focus('.moldura'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(500);
  relatar(nome, `D-pad ↑ no player: lofi → ${await canal(p)} (1º da grade)`, (await canal(p)) === 'acustico');
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(500);
  relatar(nome, `D-pad ↓ volta: ${await canal(p)}`, (await canal(p)) === 'lofi');
  await verificar(nome, p, erros, ctx);
  await ctx.close();
}

// ---------- PT e ES separados; kids só canais kids ----------
{
  const { ctx, p } = await abrir({ vp: { width: 1280, height: 800 } });
  await p.evaluate(() => localStorage.setItem('sintoniza:minha-grade:pt-BR', JSON.stringify({ ids: ['dev', 'curiosos', 'lofi', 'kids'], ligado: true })));
  await p.goto(BASE + '?lang=es'); await p.waitForSelector('.dial-botao', { state: 'attached' }); await p.waitForTimeout(600);
  const es = await dial(p);
  relatar('es', `grade PT não vale no ES (${es.length} canais)`, es.length > 4);
  await p.click('#mg-abrir');
  relatar('es', `textos em espanhol: "${await p.textContent('#mg-ligar')}"`, (await p.textContent('#mg-ligar')) === 'Solo mi grilla');
  await p.goto(BASE + '?modo=kids'); await p.waitForSelector('.dial-botao', { state: 'attached' }); await p.waitForTimeout(800);
  const k = await dial(p);
  relatar('kids', `só canais kids da grade, na ordem (${k})`, k.join() === 'curiosos,kids');
  const outros = await p.$$eval('#mg-outros [data-id]', (l) => l.map((x) => x.dataset.id));
  relatar('kids', 'editor oferece só canais kids', !outros.some((id) => ['dev', 'lofi', 'tech'].includes(id)));
  await ctx.close();
}

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
