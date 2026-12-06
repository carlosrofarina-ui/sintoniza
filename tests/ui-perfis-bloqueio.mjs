// Tempo esgotado / hora de dormir: NENHUM caminho volta a tocar vídeo sem o PIN.
// YouTube falso conta cada vídeo carregado/retomado (window.__toques). Caminhos: CH±, toque no guia/bloco, busca,
// deep link ?canal=, sintoniza:// (frio e quente), notificação de favorito e de lembrete, teclas/D-pad, recarregar,
// trocar idioma, continuar de onde parou; também o tempo acabando com o vídeo tocando. Controles e guia escondidos;
// axe AA, CSP 0, PT e ES.   Uso: BASE=… SHOTS=… node tests/ui-perfis-bloqueio.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { chaveDia } from '../js/perfis.js';

const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const FAKE_YT = `window.__toques = 0; window.__paradas = 0;
window.YT = { PlayerState: { ENDED: 0, PLAYING: 1 }, Player: class {
  constructor(el, o) { window.__toques++; this.o = o; const f = document.createElement('iframe'); f.id = el.id || 'player'; f.src = 'about:blank';
    el.replaceWith(f); this.f = f; window.__yt = this; setTimeout(() => { o.events.onReady({ target: this }); }, 10); }
  loadVideoById() { window.__toques++; } playVideo() { window.__toques++; } stopVideo() { window.__paradas++; }
  getIframe() { return this.f; } mute() {} unMute() {} setVolume() {} getCurrentTime() { return 0; } getPlayerState() { return 1; }
  loadModule() {} unloadModule() {} setOption() {} seekTo() {} estado(s) { this.o.events.onStateChange({ data: s }); } } };
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();`;

const LIA = { id: 'plia', nome: 'Lia', avatar: 'foguete', faixa: '0-3', limiteMin: 30, dormir: null, acordar: '07:00' };
const TEO = { id: 'pteo', nome: 'Téo', avatar: 'gato', faixa: '10-12', limiteMin: null, dormir: '00:00', acordar: '23:59' }; // dormindo o dia todo
const PIN = { sal: 's', hash: '0'.repeat(64) };
const tempo = (ms) => ({ dia: chaveDia(new Date()), usado: { plia: ms }, extra: {} });
const ESGOTADO = { 'sintoniza:pin': PIN, 'sintoniza:perfis': [LIA, TEO], 'sintoniza:perfil': 'plia', 'sintoniza:tempo': tempo(30 * 60_000), 'sintoniza:ultimo': 'cantigas' };
const DORMIR = { ...ESGOTADO, 'sintoniza:perfil': 'pteo' };

// Capacitor falso: guarda os ouvintes para disparar deep link e notificações como o Android faria.
const NATIVO = (url) => `window.__ouv = {};
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
  App: { addListener(n, fn) { (window.__ouv[n] ??= []).push(fn); return { remove() {} }; }, getLaunchUrl: async () => (${JSON.stringify(url)} ? { url: ${JSON.stringify(url)} } : null) },
  LocalNotifications: { addListener(n, fn) { (window.__ouv[n] ??= []).push(fn); return { remove() {} }; }, getPending: async () => ({ notifications: [] }),
    checkPermissions: async () => ({ display: 'granted' }), schedule: async () => ({}), cancel: async () => ({}) } } };`;

async function abrir(semente, { url = '?modo=kids', nativo = null, vp = CEL, bypassCSP = false } = {}) {
  const ctx = await b.newContext({ locale: 'pt-BR', colorScheme: 'dark', bypassCSP, ...vp });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('semeado')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v)); sessionStorage.setItem('semeado', '1'); } }, semente);
  if (nativo != null) await ctx.addInitScript({ content: NATIVO(nativo) });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.kids-tela:not([hidden])', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(800);
  return { ctx, p, erros };
}
const toques = (p) => p.evaluate(() => window.__toques ?? 0);
const telaOk = (p, tipo) => p.evaluate((tp) => { const t = document.querySelector('.kids-tela'); return !!t && !t.hidden && t.dataset.tipo === tp && document.querySelector('.tela-video').hidden; }, tipo);
async function conferir(nome, p, tipo, antes = 0) {
  const n = await toques(p);
  relatar(nome, `vídeos tocados: ${n - antes}; tela ${tipo}`, n === antes && (await telaOk(p, tipo)));
}
const csp = (nome, erros) => { const c = erros.filter((e) => /Content Security Policy|CSP/i.test(e)); const o = erros.filter((e) => /pageerror/.test(e)); relatar(`${nome} CSP/erros`, `${c.length}/${o.length}`, !c.length && !o.length); };

for (const [rotulo, semente, tipo] of [['tempo', ESGOTADO, 'tempo'], ['dormir', DORMIR, 'dormir']]) {
  // deep link ?canal= + continuar de onde parou (último = cantigas)
  const { ctx, p, erros } = await abrir(semente, { url: '?modo=kids&canal=desenhos' });
  await conferir(`${rotulo}: abrir com ?canal= e último canal salvo`, p, tipo);
  const visiveis = await p.evaluate(() => ['.faixa-tv', '.barra-ctrl', '#guia', '#kids-painel', '.controles', '#ch-mais', '#ch-menos', '#player-area .info']
    .filter((s) => { const e = document.querySelector(s); return e && e.getClientRects().length; }));
  relatar(`${rotulo}: controles, guia e painel escondidos`, visiveis.join(', ') || 'só a tela calma', !visiveis.length);
  relatar(`${rotulo}: "Área dos pais" visível e focável`, await p.textContent('.kids-fim-pais button'), await p.isVisible('.kids-fim-pais button'));
  // cliques programáticos em tudo que sintoniza (mesmo escondido): CH±, dial, blocos do guia, busca, trava
  await p.evaluate(() => { for (const s of ['#ch-mais', '#ch-menos', '.dial-botao', '#guia-corpo button', '#guia-corpo [data-canal]', '#guia button', '.busca-resultado button', '.trava-botao', '#sync']) document.querySelectorAll(s).forEach((e) => e.click()); });
  await p.waitForTimeout(300);
  await conferir(`${rotulo}: CH±, dial, guia, busca e "Ao vivo" clicados`, p, tipo);
  // teclado / D-pad / controle remoto
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'ChannelUp', 'ChannelDown', 'MediaPlayPause', 'MediaPlay', 'Enter', ' ', '1', '0', '2', 'k', 'Escape']) await p.keyboard.press(k).catch(() => {});
  await p.waitForTimeout(400);
  await conferir(`${rotulo}: teclas, D-pad e controle remoto`, p, tipo);
  if (rotulo === 'tempo') {
    csp(rotulo, erros);
    await p.screenshot({ path: `${OUT}/tempo-esgotado-sem-controles-celular.png` });
  }
  // recarregar
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('.kids-tela:not([hidden])', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600);
  await conferir(`${rotulo}: recarregar a página`, p, tipo);
  // trocar idioma
  await p.selectOption('#idioma', 'es').catch(() => {}); await p.waitForLoadState('domcontentloaded'); await p.waitForSelector('.kids-tela:not([hidden])', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(800);
  const es = await p.textContent('.kids-tela').catch(() => '');
  relatar(`${rotulo}: trocar idioma (ES)`, es.trim().split('\n')[0], /¡(Se acabó|Buenas noches)/.test(es));
  await conferir(`${rotulo}: depois de trocar idioma`, p, tipo);
  if (rotulo === 'dormir') await p.screenshot({ path: `${OUT}/dormir-sem-controles-es-celular.png` });
  await ctx.close();
}

// axe AA na tela calma (PT, claro e escuro)
for (const colorScheme of ['dark', 'light']) {
  const { ctx, p } = await abrir(ESGOTADO, { bypassCSP: true });
  await p.emulateMedia({ colorScheme });
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] })).violations.map((x) => x.id));
  relatar(`axe ${colorScheme}`, v.join(', ') || '0 violações', !v.length);
  await ctx.close();
}

// app nativo: sintoniza:// a frio e a quente, notificação de favorito e de lembrete, D-pad
{
  const { ctx, p, erros } = await abrir(ESGOTADO, { nativo: 'sintoniza://canal/102' });
  await conferir('nativo: aberto a frio por sintoniza://canal/102', p, 'tempo');
  const ouv = await p.evaluate(() => Object.fromEntries(Object.entries(window.__ouv).map(([k, v]) => [k, v.length])));
  relatar('nativo: ouvintes registrados', JSON.stringify(ouv), ouv.appUrlOpen >= 1 && ouv.localNotificationActionPerformed >= 1);
  await p.evaluate(() => {
    for (const fn of window.__ouv.appUrlOpen ?? []) fn({ url: 'sintoniza://canal/103' });
    for (const fn of window.__ouv.localNotificationActionPerformed ?? []) {
      fn({ notification: { extra: { tipo: 'favorito', canalId: 'cantigas', url: 'sintoniza://canal/102' } } });
      fn({ notification: { extra: { canalId: 'desenhos' } } });
    }
  });
  for (const k of ['ArrowUp', 'ArrowDown', 'Enter']) await p.keyboard.press(k);
  await p.waitForTimeout(500);
  await conferir('nativo: sintoniza:// a quente, notificação de favorito e de lembrete, D-pad', p, 'tempo');
  csp('nativo', erros);
  await ctx.close();
}

// o tempo acaba COM o vídeo tocando: para, e nada volta a tocar
{
  const quase = { ...ESGOTADO, 'sintoniza:tempo': tempo(30 * 60_000 - 2000) };
  const ctx = await b.newContext({ locale: 'pt-BR', colorScheme: 'dark', ...CEL });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('semeado')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('semeado', '1'); } }, quase);
  const p = await ctx.newPage();
  await p.goto(BASE + '?modo=kids', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__yt, null, { timeout: 20000 });
  relatar('antes de acabar: vídeo tocando', `toques ${await toques(p)}`, (await toques(p)) >= 1);
  await p.evaluate(() => window.__yt.estado(1)); // PLAYING: o relógio começa a contar
  await p.waitForSelector('.kids-tela[data-tipo="tempo"]:not([hidden])', { timeout: 25000 }).catch(() => {});
  const antes = await toques(p);
  relatar('tempo acabou tocando: vídeo parado', `stopVideo ${await p.evaluate(() => window.__paradas)}`, (await p.evaluate(() => window.__paradas)) >= 1 && (await telaOk(p, 'tempo')));
  await p.evaluate(() => { window.__yt.estado(2); window.__yt.estado(1); document.querySelectorAll('#ch-mais, #ch-menos, .dial-botao, #sync').forEach((e) => e.click()); });
  for (const k of ['ArrowUp', 'PageDown', 'Enter', ' ']) await p.keyboard.press(k);
  await p.waitForTimeout(5000); // mais que o atraso do Retomador da trava (RETOMAR_MS)
  await conferir('tempo acabou tocando: pausa/CH±/teclas não retomam', p, 'tempo', antes);
  await ctx.close();
}

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo ok');
process.exit(falhas ? 1 : 0);
