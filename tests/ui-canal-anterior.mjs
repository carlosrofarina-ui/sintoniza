// Canal anterior: botão "Último canal" e teclas (Backspace fora de campos, MediaLast do controle) alternam entre
// os 2 últimos canais; kids só canais kids; PT/ES/EN; axe AA, CSP sem violação, nada sobre o iframe.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-canal-anterior.mjs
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

async function abrir(url, { locale = 'pt-BR', bypassCSP = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale, bypassCSP });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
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

/** Alterna e confere: dial[0] → dial[1] → botão → Backspace → MediaLast; Backspace num campo de texto não troca. */
async function fluxo(nome, url, opts, rotulo) {
  const { ctx, p, erros } = await abrir(url, opts);
  const ids = await p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  const a = await canal(p);
  relatar(`${nome} começa sem anterior`, 'desabilitado', await p.isDisabled('#canal-volta'));
  const outro = ids.find((x) => x !== a);
  await p.click(`.dial-botao[data-id="${outro}"]`);
  relatar(`${nome} rótulo`, `${await p.textContent('#canal-volta')} / ${await p.getAttribute('#canal-volta', 'aria-label')}`,
    (await p.textContent('#canal-volta')).trim() === rotulo && !(await p.isDisabled('#canal-volta'))
    && (await p.getAttribute('#canal-volta', 'aria-label')).startsWith(rotulo)); // nome acessível contém o texto visível (WCAG 2.5.3)
  await p.click('#canal-volta');
  relatar(`${nome} botão volta`, await canal(p), (await canal(p)) === a);
  await p.locator('body').focus(); await p.keyboard.press('Backspace');
  relatar(`${nome} Backspace alterna`, await canal(p), (await canal(p)) === outro);
  await p.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'MediaLast', bubbles: true, cancelable: true })));
  relatar(`${nome} tecla do controle (MediaLast)`, await canal(p), (await canal(p)) === a);
  const campo = p.locator('input[type=search]:visible, input[type=text]:visible').first();
  if (await campo.count()) {
    await campo.focus(); await campo.fill('ab'); await p.keyboard.press('Backspace');
    relatar(`${nome} Backspace em campo não troca`, `${await canal(p)} / "${await campo.inputValue()}"`, (await canal(p)) === a && (await campo.inputValue()) === 'a');
  }
  conferirErros(nome, erros);
  await p.locator('.controles').screenshot({ path: `${OUT}/canal-anterior-${nome}.png` }).catch(() => {});
  await ctx.close();
  return ids;
}

const idsPt = await fluxo('pt', '', {}, 'Último canal');
await fluxo('es', '?lang=es', { locale: 'es' }, 'Último canal');
await fluxo('en', '?lang=en', { locale: 'en' }, 'Last channel');

// kids: só canais kids no dial; alternar continua dentro deles
{
  const { ctx, p, erros } = await abrir('?modo=kids');
  const kids = await p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  relatar('kids subconjunto', `${kids.length} de ${idsPt.length}`, kids.length > 1 && kids.length < idsPt.length);
  const a = await canal(p); const outro = kids.find((x) => x !== a);
  await p.click(`.dial-botao[data-id="${outro}"]`); await p.click('#canal-volta');
  relatar('kids volta ao canal kids', await canal(p), (await canal(p)) === a && kids.includes(a));
  conferirErros('kids', erros);
  await ctx.close();
}

// axe AA + nada sobre o iframe, com o botão habilitado
for (const cs of ['dark', 'light']) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'pt-BR', colorScheme: cs, bypassCSP: true });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  const q = await ctx.newPage(); await q.goto(BASE); await q.waitForSelector('.dial-botao', { state: 'attached' }); await q.waitForTimeout(800);
  const ids = await q.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  await q.click(`.dial-botao[data-id="${ids[1]}"]`); await q.locator('#canal-volta').scrollIntoViewIfNeeded(); await esperarTransicoes(q);
  await q.addScriptTag({ content: axeSrc });
  const v = await q.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'], exclude: [['iframe']] })).violations.map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target}`));
  relatar(`axe AA ${cs}`, v.join(' | ') || '0 violações', !v.length);
  const s = await sobreposicoes(q); relatar(`nada sobre o iframe ${cs}`, s.join(', ') || 'limpo', !s.length);
  await ctx.close();
}

await b.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
