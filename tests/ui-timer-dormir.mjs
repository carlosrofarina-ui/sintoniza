// Timer para dormir: 15/30/60/90 min; aviso discreto 1 min antes (ao lado do seletor, nunca sobre o iframe) com
// "Mais 15 min" e "Cancelar"; no fim pausa pela API do YouTube (pauseVideo) e não volta a tocar sozinho; escolher
// canal acorda; vale só na sessão; canal ao vivo também; PT/ES/EN; kids; TV (foco no aviso); axe AA, CSP.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-timer-dormir.mjs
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
// YouTube falso que conta as chamadas da API (window.__yt)
const FAKE_YT = `window.__yt = { pause: 0, load: 0, play: 0 }; window.YT = { PlayerState: { ENDED: 0, PLAYING: 1 }, Player: class {
  constructor(el, o) { const f = document.createElement('iframe'); f.id = el.id || 'player'; f.src = 'about:blank'; el.replaceWith(f); this.f = f; this.o = o;
    setTimeout(() => { o.events.onReady({ target: this }); o.events.onStateChange({ data: 1 }); }, 10); }
  loadVideoById() { window.__yt.load++; setTimeout(() => this.o.events.onStateChange({ data: 1 }), 5); } cueVideoById() {} getIframe() { return this.f; } mute() {} unMute() {} setVolume() {}
  playVideo() { window.__yt.play++; } pauseVideo() { window.__yt.pause++; } stopVideo() {} getCurrentTime() { return 0; } loadModule() {} unloadModule() {} setOption() {} seekTo() {} getPlayerState() { return 1; } } };
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();`;
const b = await chromium.launch();
const MIN = 60_000;
const yt = (p) => p.evaluate(() => ({ ...window.__yt }));
const visivel = (p, s) => p.locator(s).isVisible();

async function abrir(url, { locale = 'pt-BR', bypassCSP = false, vp = { width: 1280, height: 800 }, cs = 'dark' } = {}) {
  const ctx = await b.newContext({ viewport: vp, locale, bypassCSP, colorScheme: cs });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.clock.install({ time: new Date('2026-12-10T21:00:00') });
  await p.goto(BASE + url); await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20_000 });
  await p.clock.runFor(1500);
  return { ctx, p, erros };
}
function conferirErros(nome, erros) {
  const csp = erros.filter((e) => /Content Security Policy/i.test(e));
  relatar(`${nome} CSP`, `${csp.length} violação(ões)`, !csp.length);
  const pe = erros.filter((e) => e.startsWith('pageerror'));
  relatar(`${nome} sem erro de JS`, pe.join(' / ') || 'nenhum', !pe.length);
}
async function axeELimpo(nome, p) {
  const s = await sobreposicoes(p); relatar(`${nome} nada sobre o iframe`, s.join(', ') || 'limpo', !s.length);
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'], exclude: [['iframe']] })).violations.map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target}`));
  relatar(`${nome} axe AA`, v.join(' | ') || '0 violações', !v.length);
}

// ---------- fluxo completo (PT, canal gravado) ----------
{
  const { ctx, p, erros } = await abrir('?canal=dev');
  relatar('opções 15/30/60/90', '', (await p.$$eval('#timer option', (o) => o.map((x) => x.value).join())) === '0,15,30,60,90');
  await p.selectOption('#timer', '15');
  relatar('mostra até quando', await p.textContent('.timer-ate'), /^até \d\d:\d\d$/.test(await p.textContent('.timer-ate')));
  relatar('sessão gravada', '', (await p.evaluate(() => sessionStorage.getItem('sintoniza:timer'))) !== null);
  await p.clock.runFor(13 * MIN + 30_000);
  relatar('sem aviso antes do último minuto', '', !(await visivel(p, '#timer-aviso')));
  await p.clock.runFor(31_000);
  relatar('aviso no último minuto', await p.textContent('#timer-aviso-txt'), await visivel(p, '#timer-aviso'));
  relatar('aviso no #aviso (leitor de tela)', await p.textContent('#aviso'), (await p.textContent('#aviso')).includes('1 minuto'));
  await p.locator('.controles').screenshot({ path: `${OUT}/timer-aviso-pt.png` }).catch(() => {});
  const antes = await p.textContent('.timer-ate');
  await p.click('#timer-mais');
  relatar('mais 15 min', `${antes} → ${await p.textContent('.timer-ate')}`, !(await visivel(p, '#timer-aviso')) && antes !== (await p.textContent('.timer-ate')));
  await p.clock.runFor(15 * MIN); // fim era 21:15 → 21:30; agora ≈ 21:29
  relatar('ainda não pausou', JSON.stringify(await yt(p)), (await yt(p)).pause === 0);
  relatar('aviso de novo', '', await visivel(p, '#timer-aviso'));
  await p.clock.runFor(90_000);
  const y1 = await yt(p);
  relatar('pausou pela API no fim', JSON.stringify(y1), y1.pause === 1);
  relatar('seletor volta a "Sem timer"', await p.inputValue('#timer'), (await p.inputValue('#timer')) === '0' && !(await visivel(p, '#timer-aviso')) && !(await visivel(p, '.timer-ate')));
  relatar('sessão limpa', '', (await p.evaluate(() => sessionStorage.getItem('sintoniza:timer'))) === null);
  await p.clock.runFor(45 * MIN); // vários fins de episódio: nada volta a tocar sozinho
  const y2 = await yt(p);
  relatar('dormindo: não volta a tocar sozinho', JSON.stringify(y2), y2.load === y1.load && y2.pause === 1);
  const ids = await p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  await p.click(`.dial-botao[data-id="${ids[2]}"]`); await p.clock.runFor(500);
  relatar('escolher canal acorda', JSON.stringify(await yt(p)), (await yt(p)).load > y2.load);
  conferirErros('pt', erros);
  await ctx.close();
}

// ---------- cancelar, sessão e canal ao vivo ----------
{
  const { ctx, p, erros } = await abrir('?canal=lofi');
  await p.selectOption('#timer', '30');
  await p.reload(); await p.waitForSelector('.dial-botao', { state: 'attached' }); await p.clock.runFor(1500);
  relatar('recarregar mantém (sessão)', `${await p.inputValue('#timer')} / ${await p.textContent('.timer-ate')}`, (await p.inputValue('#timer')) === '30' && await visivel(p, '.timer-ate'));
  await p.clock.runFor(29 * MIN + 5000);
  relatar('ao vivo: aviso', '', await visivel(p, '#timer-aviso'));
  await p.focus('#timer-cancelar'); await p.keyboard.press('Enter');
  relatar('cancelar pelo teclado', `${await p.inputValue('#timer')} / foco ${await p.evaluate(() => document.activeElement.id)}`,
    (await p.inputValue('#timer')) === '0' && !(await visivel(p, '#timer-aviso')) && (await p.evaluate(() => document.activeElement.id)) === 'timer');
  await p.clock.runFor(2 * MIN);
  relatar('cancelado não pausa', JSON.stringify(await yt(p)), (await yt(p)).pause === 0);
  await p.selectOption('#timer', '15'); await p.clock.runFor(15 * MIN + 2000);
  relatar('ao vivo: pausa no fim', JSON.stringify(await yt(p)), (await yt(p)).pause === 1);
  conferirErros('ao-vivo', erros);
  await ctx.close();
  const c2 = await b.newContext(); await c2.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  const q = await c2.newPage(); await q.goto(BASE + '?canal=lofi'); await q.waitForSelector('.dial-botao', { state: 'attached' });
  relatar('nova sessão começa sem timer', await q.inputValue('#timer'), (await q.inputValue('#timer')) === '0');
  await c2.close();
}

// ---------- idiomas, kids, TV ----------
for (const [nome, url, locale, mais] of [['es', '?lang=es', 'es', '15 min más'], ['en', '?lang=en', 'en', '15 more min'], ['kids', '?modo=kids', 'pt-BR', 'Mais 15 min'], ['tv', '?tv=1&canal=dev', 'pt-BR', 'Mais 15 min']]) {
  const { ctx, p, erros } = await abrir(url, { locale, vp: nome === 'tv' ? { width: 1920, height: 1080 } : undefined });
  await p.selectOption('#timer', '15'); await p.clock.runFor(14 * MIN + 5000);
  relatar(`${nome} aviso traduzido`, `${await p.textContent('#timer-aviso-txt')} / ${await p.textContent('#timer-mais')}`, (await visivel(p, '#timer-aviso')) && (await p.textContent('#timer-mais')) === mais);
  if (nome === 'tv') {
    relatar('tv: foco vai para "Mais 15 min"', await p.evaluate(() => document.activeElement.id), (await p.evaluate(() => document.activeElement.id)) === 'timer-mais');
    await p.keyboard.press('Enter');
    relatar('tv: OK adia', '', !(await visivel(p, '#timer-aviso')));
  }
  conferirErros(nome, erros);
  await p.locator('.controles').screenshot({ path: `${OUT}/timer-aviso-${nome}.png` }).catch(() => {});
  await ctx.close();
}

// ---------- axe AA + nada sobre o iframe com o aviso aberto ----------
for (const cs of ['dark', 'light']) {
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const nome = `${cs}-${vp.width}`;
    const { ctx, p } = await abrir('?canal=dev', { bypassCSP: true, vp, cs });
    await p.selectOption('#timer', '15'); await p.clock.runFor(14 * MIN + 5000);
    await p.locator('#timer-aviso').scrollIntoViewIfNeeded(); await p.clock.runFor(1000); await esperarTransicoes(p).catch(() => {});
    await p.locator('.controles').screenshot({ path: `${OUT}/timer-aviso-${nome}.png` }).catch(() => {});
    await axeELimpo(nome, p);
    await ctx.close();
  }
}

await b.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
