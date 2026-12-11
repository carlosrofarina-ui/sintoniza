// Surpreenda-me: sintoniza um canal aleatório ≠ atual dentro da lista ativa (idioma, Minha grade, kids só kids);
// PT/ES/EN; axe AA, CSP sem violação, nada sobre o iframe.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-surpreenda.mjs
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

async function abrir(url, { locale = 'pt-BR', bypassCSP = false, storage = null } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale, bypassCSP });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  if (storage) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url); await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20_000 }); await p.waitForTimeout(800);
  return { ctx, p, erros };
}
function conferirErros(nome, erros) {
  const csp = erros.filter((e) => /Content Security Policy/i.test(e));
  relatar(`${nome} CSP`, `${csp.length} violação(ões)`, !csp.length);
  const pe = erros.filter((e) => e.startsWith('pageerror'));
  relatar(`${nome} sem erro de JS`, pe.join(' / ') || 'nenhum', !pe.length);
}

/** Clica N vezes: nunca repete o atual e só cai em canais de `permitidos` (padrão: o dial). */
async function sortear(nome, url, opts = {}, rotulo, permitidos) {
  const { ctx, p, erros } = await abrir(url, opts);
  const dial = await p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  const ok = permitidos ?? dial;
  relatar(`${nome} rótulo`, await p.textContent('#zap-surpresa'), (await p.textContent('#zap-surpresa')).includes(rotulo));
  const vistos = new Set(); let repetiu = 0; const fora = [];
  for (let i = 0; i < 12; i++) {
    const antes = await canal(p);
    if (i % 2) { await p.focus('#zap-surpresa'); await p.keyboard.press('Enter'); } else await p.click('#zap-surpresa');
    await p.waitForTimeout(60);
    const agora = await canal(p);
    if (agora === antes) repetiu++;
    if (!ok.includes(agora)) fora.push(agora);
    vistos.add(agora);
  }
  relatar(`${nome} nunca repete o atual`, `${repetiu} repetição(ões)`, !repetiu);
  relatar(`${nome} só canais permitidos`, fora.join(',') || `${vistos.size} canais distintos`, !fora.length && vistos.size > 1);
  conferirErros(nome, erros);
  await ctx.close();
  return dial;
}

const todosPt = await sortear('pt', '', {}, 'Surpreenda-me');
await sortear('es', '?lang=es', { locale: 'es' }, 'Sorpréndeme');
await sortear('en', '?lang=en', { locale: 'en' }, 'Surprise me');
const kids = await sortear('kids', '?modo=kids', {}, 'Surpreenda-me');
relatar('kids só canais kids', `${kids.length} de ${todosPt.length}`, kids.length > 1 && kids.length < todosPt.length);
const grade = todosPt.slice(3, 6);
await sortear('minha-grade', `?canal=${grade[0]}`, { storage: { 'sintoniza:minha-grade:pt-BR': JSON.stringify({ ids: grade, ligado: true }) } }, 'Surpreenda-me', grade);

for (const cs of ['dark', 'light']) {
  for (const url of ['', '?modo=kids']) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'pt-BR', colorScheme: cs, bypassCSP: true });
    await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
    const q = await ctx.newPage(); await q.goto(BASE + url); await q.waitForSelector('.dial-botao', { state: 'attached' }); await q.waitForTimeout(800);
    await q.click('#zap-surpresa'); await q.locator('#zap-surpresa').scrollIntoViewIfNeeded(); await esperarTransicoes(q);
    await q.locator('.controles').screenshot({ path: `${OUT}/surpreenda-${cs}${url ? '-kids' : ''}.png` }).catch(() => {});
    await q.addScriptTag({ content: axeSrc });
    const v = await q.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'], exclude: [['iframe']] })).violations.map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target}`));
    relatar(`axe AA ${cs}${url}`, v.join(' | ') || '0 violações', !v.length);
    const s = await sobreposicoes(q); relatar(`nada sobre o iframe ${cs}${url}`, s.join(', ') || 'limpo', !s.length);
    await ctx.close();
  }
}

await b.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
