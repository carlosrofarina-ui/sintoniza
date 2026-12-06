// Player resiliente + página de status. IFrame API falso (CI não alcança o YouTube): erro → pula para o próximo
// programa com aviso discreto fora do iframe; 3 pulos seguidos → "sem sinal"; travado 15 s → pula; evento erro_player.
// Status: claro/escuro, celular, ES, erros 24 h do coletor (rota simulada); axe 0, CSP 0, player-limpo.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-player-resiliente.mjs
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
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 900 } };

// YT falso: cria um iframe vazio (como o real) e expõe o último player em window.__yt para o teste disparar eventos.
const FAKE_YT = `window.YT = { PlayerState: { ENDED: 0, PLAYING: 1 }, Player: class {
  constructor(el, o) { this.o = o; this.v = o.videoId; const f = document.createElement('iframe'); f.id = el.id || 'player'; f.src = 'about:blank';
    f.setAttribute('allow', 'autoplay'); el.replaceWith(f); this.f = f; window.__yt = this; window.__carregados = [o.videoId];
    setTimeout(() => { o.events.onReady({ target: this }); o.events.onStateChange({ data: -1 }); }, 10); }
  loadVideoById({ videoId }) { this.v = videoId; window.__carregados.push(videoId); setTimeout(() => this.o.events.onStateChange({ data: -1 }), 5); }
  getIframe() { return this.f; } mute() {} unMute() {} setVolume() {} playVideo() {} stopVideo() {} getCurrentTime() { return 0; }
  loadModule() {} unloadModule() {} setOption() {} seekTo() {}
  erro(c) { this.o.events.onError({ data: c }); } estado(s) { this.o.events.onStateChange({ data: s }); } } };
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();`;

async function abrir(ctxOpts, url, { bypassCSP = false, relogio = false } = {}) {
  const ctx = await b.newContext({ locale: 'pt-BR', colorScheme: 'dark', bypassCSP, ...ctxOpts });
  const p = await ctx.newPage(); const erros = []; const eventos = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  await ctx.route('**/api/evento', (r) => { try { eventos.push(JSON.parse(r.request().postData())); } catch { /* */ } r.fulfill({ status: 204 }); });
  await ctx.route('**/api/status-publico', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ geradoEm: '2026-12-06T12:00:00Z', janelaHoras: 24, erros24h: { dev: 3, lofi: 27 } }) }));
  // A medição desliga sozinha em navegador automatizado (navigator.webdriver). Aqui o /api/evento é interceptado
  // pela rota acima (nada sai da máquina), então simulamos um navegador comum para conferir os eventos.
  await p.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  if (relogio) await p.clock.install();
  await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  if (relogio) { for (let i = 0; i < 40 && /^—?$/.test((await p.textContent('#ep-titulo').catch(() => '')) ?? ''); i++) { await p.waitForTimeout(100); await p.clock.runFor(100); } await p.clock.runFor(200); }
  else await p.waitForTimeout(1500);
  return { ctx, p, erros, eventos };
}
async function conferirCSP(nome, erros) {
  const c = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  const o = erros.filter((e) => !/youtube|ERR_|net::|Failed to load resource|Permissions policy/i.test(e) && !c.includes(e));
  relatar(`${nome} CSP`, `${c.length}`, !c.length);
  relatar(`${nome} console`, o.join(' / ') || 'sem erros', !o.length);
}
async function axe(p, nome) {
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
    .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(`${nome} axe`, v.join(' | ') || '0 violações', !v.length);
}
const titulo = (p) => p.textContent('#ep-titulo');
const avisoVisivel = (p) => p.evaluate(() => { const a = document.querySelector('.aviso-player'); return a && !a.hidden ? a.textContent : ''; });

// ---------- pular sozinho (celular) ----------
{
  const { ctx, p, erros, eventos } = await abrir(CEL, '?canal=dev');
  const t0 = await titulo(p); const v0 = await p.evaluate(() => window.__yt?.v);
  relatar('IFrame falso carregou', v0, !!v0);
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(400);
  const t1 = await titulo(p); const av = await avisoVisivel(p);
  relatar('erro 150 → próximo programa do canal', `${t0} → ${t1}`, t1 !== t0 && (await p.evaluate(() => window.__yt.v)) !== v0);
  relatar('aviso discreto na faixa', av, av === 'Programa indisponível, seguindo para o próximo');
  relatar('#aviso (leitor de tela) recebe o mesmo texto', await p.textContent('#aviso'), (await p.textContent('#aviso')) === av);
  const encav = await p.evaluate(() => { const a = document.querySelector('.faixa-meio .aviso-player'); if (!a) return 'sem pílula';
    const fundo = getComputedStyle(a).backgroundColor; const outros = [...a.parentElement.children].filter((e) => e !== a && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    const ar = a.getBoundingClientRect(); const ok = a.scrollHeight <= a.clientHeight + 1 && ar.height > 0;
    return /rgba\(.*, 0?\.\d+\)$/.test(fundo) || outros.length || !ok ? `fundo ${fundo}, visíveis ${outros.length}, cabe ${ok}` : ''; });
  relatar('aviso não encavala com o texto da pílula', encav || 'ok', !encav);
  await p.locator('.tela-video').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/pulo-celular-390.png` });
  const ev = eventos.find((e) => e.tipo === 'erro_player');
  relatar('evento erro_player com canal, código e vídeo', JSON.stringify(ev), ev?.canal === 'dev' && ev?.codigo === 150 && ev?.video === v0);
  // tocou: zera; depois 3 falhas seguidas pulam e a 4ª mostra "sem sinal"
  await p.evaluate(() => window.__yt.estado(1));
  for (let i = 0; i < 3; i++) { await p.evaluate(() => window.__yt.erro(100)); await p.waitForTimeout(150); }
  relatar('3 pulos seguidos ainda tocam', await titulo(p), !(await p.locator('.tela-video.sem-sinal-on').count()));
  await p.evaluate(() => window.__yt.erro(101)); await p.waitForTimeout(300);
  const osd = await p.locator('.sem-sinal-osd:not([hidden])').count();
  relatar('4ª falha seguida → sem sinal com botão de outro canal', `${osd} osd, botão: ${await p.locator('.sem-sinal-osd button').textContent().catch(() => '—')}`, osd === 1 && (await p.locator('.sem-sinal-osd button').count()) === 1);
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(200);
  relatar('em "sem sinal" novos erros não pulam mais', `${eventos.filter((e) => e.tipo === 'erro_player').length} eventos`, eventos.filter((e) => e.tipo === 'erro_player').length === 5);
  await p.click('.sem-sinal-osd button'); await p.waitForTimeout(400);
  relatar('botão sintoniza outro canal e o player volta', await p.textContent('#canal-nome'), !(await p.locator('.tela-video.sem-sinal-on').count()));
  await conferirCSP('pulo', erros);
  await ctx.close();
}

// ---------- aviso em ES no celular (texto mais longo) ----------
{
  const { ctx, p } = await abrir({ ...CEL, locale: 'es' }, '?canal=dev&lang=es');
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(400);
  const r = await p.evaluate(() => { const a = document.querySelector('.faixa-meio .aviso-player'); const outros = [...a.parentElement.children].filter((e) => e !== a && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    return { txt: a.textContent, visiveis: outros.length, cabe: a.scrollHeight <= a.clientHeight + 1 }; });
  relatar('ES: aviso substitui a pílula', JSON.stringify(r), r.txt === 'Programa no disponible, pasando al siguiente' && !r.visiveis);
  await p.locator('.tela-video').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/pulo-celular-390-es.png` });
  await ctx.close();
}

// ---------- navegador automatizado (CI/Playwright) nunca envia para o coletor ----------
{
  const ctx = await b.newContext(DESK); const p = await ctx.newPage(); const eventos = [];
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  await ctx.route('**/api/evento', (r) => { eventos.push(r.request().postData()); r.fulfill({ status: 204 }); });
  await p.goto(BASE + '?canal=dev'); await p.waitForTimeout(1500);
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(400);
  relatar('webdriver: nenhum evento de teste sai', `${eventos.length} eventos`, eventos.length === 0);
  await ctx.close();
}

// ---------- travado 15 s sem tocar → pula (relógio falso) ----------
{
  const { ctx, p, eventos } = await abrir(DESK, '?canal=dev', { relogio: true });
  // conta pulos pelo evento 900 (o título pode mudar sozinho: o programa da grade pode acabar no meio do teste)
  const travados = () => eventos.filter((e) => e.tipo === 'erro_player' && e.codigo === 900).length;
  await p.clock.runFor(10_000);
  relatar('antes de 15 s não pula', `${travados()} pulos`, travados() === 0);
  await p.clock.runFor(6_000);
  relatar('travado > 15 s → pula (erro 900)', `${travados()} pulos`, travados() === 1);
  await p.evaluate(() => window.__yt.estado(1)); const n2 = travados();
  await p.clock.runFor(30_000);
  relatar('tocando não pula', `${travados() - n2} pulos novos`, travados() === n2);
  await ctx.close();
}

// ---------- live 24/7: reconecta 1x, depois desiste ----------
{
  const { ctx, p } = await abrir(DESK, '?canal=lofi');
  const live = await p.evaluate(() => window.__yt.v);
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(300);
  relatar('live caiu → reconecta o mesmo vídeo', `${await avisoVisivel(p)}`, (await p.evaluate(() => window.__yt.v)) === live && /Reconectando/.test(await avisoVisivel(p)));
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(300);
  const semSinal = await p.locator('.tela-video.sem-sinal-on').count();
  relatar('2ª queda → programação gravada ou sem sinal', `sem sinal=${semSinal} vídeo=${await p.evaluate(() => window.__yt.v)}`, semSinal === 1 || (await p.evaluate(() => window.__yt.v)) !== live);
  await ctx.close();
}

// ---------- player-limpo com o aviso na tela ----------
{
  const { ctx, p } = await abrir(DESK, '?canal=dev', { bypassCSP: true });
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(300);
  const sob = await sobreposicoes(p);
  relatar('player-limpo com aviso de pulo', sob.join(', ') || 'nada sobre o iframe', !sob.length);
  await axe(p, 'player com aviso');
  await ctx.close();
}

// ---------- página de status ----------
for (const [nome, opts, url] of [['status desktop escuro', { ...DESK, colorScheme: 'dark' }, 'saude.html'], ['status desktop claro', { ...DESK, colorScheme: 'light' }, 'saude.html'],
  ['status celular claro', { ...CEL, colorScheme: 'light' }, 'saude.html'], ['status celular escuro', { ...CEL, colorScheme: 'dark' }, 'saude.html']]) {
  const { ctx, p } = await abrir(opts, url, { bypassCSP: true }); // axe precisa injetar script
  await p.waitForSelector('#linhas tr');
  const lofi = await p.locator('#linhas tr', { hasText: 'Lo-fi' }).first();
  relatar(`${nome}: erros 24 h do coletor`, `${await lofi.locator('td').nth(1).textContent()}`, /27/.test(await lofi.textContent()) && /Instável/.test(await lofi.textContent()));
  relatar(`${nome}: resumo`, `${await p.textContent('#n-ok')}/${await p.textContent('#n-instavel')}/${await p.textContent('#n-fora')}`, (await p.textContent('#n-instavel')) !== '—');
  await p.screenshot({ path: `${OUT}/${nome.replace(/ /g, '-')}.png`, fullPage: false });
  await axe(p, nome);
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ ...DESK, locale: 'es' }, 'saude.html?lang=es');
  await p.waitForSelector('#linhas tr');
  await conferirCSP('status (sem bypass)', erros);
  relatar('status ES', `${await p.textContent('h1')} | ${await p.locator('.pilula').first().textContent()}`, (await p.textContent('h1')) === 'Estado de los canales' && (await p.getAttribute('html', 'lang')) === 'es');
  await ctx.close();
}
{ // coletor fora: a página continua útil
  const ctx = await b.newContext(DESK); const p = await ctx.newPage();
  await ctx.route('**/api/status-publico', (r) => r.fulfill({ status: 502 }));
  await p.goto(BASE + 'saude.html'); await p.waitForSelector('#linhas tr');
  relatar('status sem coletor', await p.textContent('#erros-fonte'), /indisponível/.test(await p.textContent('#erros-fonte')));
  await ctx.close();
}

// Modo infantil e canais infantis: nada é medido (nem erro do player); o modo normal continua medindo
{
  const { ctx, p, eventos } = await abrir(CEL, '?modo=kids');
  await p.evaluate(() => { window.__yt.estado(1); window.__yt.erro(150); });
  await p.click('#ch-mais').catch(() => {}); await p.waitForTimeout(800);
  await p.evaluate(() => window.__yt.erro(101)); await p.waitForTimeout(800);
  relatar('kids: sem audiência', eventos.length ? JSON.stringify(eventos) : '0 eventos', eventos.length === 0);
  await ctx.close();
}
{
  const { ctx, p, eventos } = await abrir(DESK, '?canal=kids');
  await p.evaluate(() => window.__yt.erro(150)); await p.waitForTimeout(800);
  const kids = eventos.filter((e) => e.canal === 'kids');
  relatar('canal infantil (modo normal): sem eventos dele', kids.length ? JSON.stringify(kids) : '0 eventos', kids.length === 0);
  await ctx.close();
}

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
