#!/usr/bin/env node
// Gera os assets da ficha da Play Store em docs/play-store/assets/ (nada disso vai para o site ou o app).
//  - celular: 6 telas 1080x1920 (viewport 360x640 @3x), PT-BR e ES; TV: 3 telas 1920x1080 (?tv=1)
//  - ícone 512x512 (cópia de img/icone-512.png), feature graphic 1024x500 e banner TV 1280x720 (marca própria,
//    SVG de img/logo-horizontal.svg + fontes do projeto; sem imagens de terceiros)
// As telas do site usam o player oficial do YouTube (precisa de rede). Uso:
//   node scripts/gerar-play-store.mjs            (sobe um servidor estático temporário na raiz do repo)
//   BASE=http://127.0.0.1:8080/ node scripts/gerar-play-store.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));

// --verificar: só confere os limites de caracteres da ficha (sem navegador, sem rede)
if (process.argv.includes('--verificar')) {
  const LIM = { titulo: 30, curta: 80, completa: 4000, 'pt-BR': 500, 'es-419': 500 };
  let ruim = 0;
  const ESPERADO = { 'ficha-pt-BR.md': ['titulo', 'curta', 'completa'], 'ficha-es-419.md': ['titulo', 'curta', 'completa'], 'notas-versao.md': ['pt-BR', 'es-419'] };
  for (const [f, campos] of Object.entries(ESPERADO)) {
    const txt = fs.readFileSync(`${raiz}docs/play-store/${f}`, 'utf8');
    const achados = [...txt.matchAll(/```([\w-]+)\n/g)].map((m) => m[1]);
    if (txt.split('```').length % 2 === 0 || campos.some((c) => !achados.includes(c))) { ruim++; console.log(`ERRO ${f}: bloco faltando ou sem fechar`); }
    for (const [, campo, corpo] of txt.matchAll(/```([\w-]+)\n([\s\S]*?)\n```/g)) {
      const n = [...corpo].length;
      const ok = LIM[campo] && n <= LIM[campo];
      if (!ok) ruim++;
      console.log(`${ok ? 'ok ' : 'ERRO'} ${f} ${campo}: ${n}/${LIM[campo] ?? '?'}`);
    }
  }
  process.exit(ruim ? 1 : 0);
}
// CALMO=1: variante sem vídeo de terceiros (o player do YouTube não carrega e fica em "Sintonizando…")
const CALMO = process.env.CALMO === '1';
const OUT = `${raiz}docs/play-store/assets/${CALMO ? 'calmo/' : ''}`;
fs.mkdirSync(OUT, { recursive: true });

async function portaLivre() {
  return new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
}
let srv, BASE = process.env.BASE;
if (!BASE) {
  const porta = await portaLivre();
  srv = spawn('python3', ['-m', 'http.server', String(porta), '--bind', '127.0.0.1'], { cwd: raiz, stdio: 'ignore' });
  BASE = `http://127.0.0.1:${porta}/`;
  for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
}

const b = await chromium.launch();
const feitos = [];
async function tela(nome, url, { vp, dpr, scheme = 'dark', locale = 'pt-BR', passos } = {}) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dpr, colorScheme: scheme, locale, isMobile: dpr > 1, hasTouch: dpr > 1, serviceWorkers: 'block', bypassCSP: CALMO });
  // a tela de boas-vindas/dicas não aparece para quem "já visitou"
  await ctx.addInitScript(() => { try { localStorage.setItem('sintoniza:visitou', '1'); } catch { /* */ } });
  await ctx.route(/\/api\//, (r) => r.fulfill({ status: 204, body: '' }));
  if (CALMO) await ctx.route(/youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/, (r) => r.abort());
  await ctx.addInitScript(() => addEventListener('message', (e) => {
    try { const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; if (typeof d?.info?.playerState === 'number') window.__ytEstado = d.info.playerState; } catch { /* */ }
  }));
  const p = await ctx.newPage();
  await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#canal-nome:not(:empty)', { timeout: 30000 }).catch(() => {});
  // player oficial do YouTube: espera o vídeo de fato tocar (sem quadro preto na captura)
  if (!CALMO) await p.waitForFunction(() => window.__ytEstado === 1, null, { timeout: 25000 }).catch(() => {});
  await p.waitForTimeout(vp.width > 1000 ? 9000 : 6000);
  // calmo: sem vídeo, o player avisa que não carregou; esconde só o aviso (é a tela de "Sintonizando…" que queremos)
  if (CALMO) await p.addStyleTag({ content: '#aviso, .aviso-player, .aviso { display: none !important; }' });
  if (passos) await passos(p);
  await p.screenshot({ path: `${OUT}${nome}.png` });
  feitos.push(nome);
  await ctx.close();
}
const CEL = { vp: { width: 360, height: 640 }, dpr: 3 };
const TV = { vp: { width: 1920, height: 1080 }, dpr: 1 };
const aoGuia = async (p) => { await p.evaluate(() => document.getElementById('guia')?.scrollIntoView({ block: 'start' })); await p.waitForTimeout(800); };

await tela('celular-1-agora-no-ar', '?canal=planeta', CEL);
await tela('celular-2-guia', '?canal=dev', { ...CEL, passos: aoGuia });
await tela('celular-3-busca', '?canal=lofi', { ...CEL, passos: async (p) => {
  await aoGuia(p);
  await p.click('.busca-abrir').catch(() => {}); await p.waitForTimeout(300);
  await p.fill('#busca-q', 'jazz').catch(() => {}); await p.waitForTimeout(900);
  await p.evaluate(() => document.getElementById('busca-campo')?.scrollIntoView({ block: 'start' })); await p.waitForTimeout(400);
} });
await tela('celular-4-kids', '?modo=kids', CEL);
await tela('celular-5-claro', '?canal=cozinha', { ...CEL, scheme: 'light' });
await tela('celular-6-espanhol', '?lang=es&canal=viajes-es', { ...CEL, locale: 'es-419' });
await tela('tv-1-agora-no-ar', '?canal=documentarios&tv=1', TV);
await tela('tv-2-guia', '?canal=jazz&tv=1', { ...TV, passos: aoGuia });
await tela('tv-3-kids', '?modo=kids&tv=1', TV);

// Arte da marca (sem imagens de terceiros): logo SVG próprio + fontes do projeto
const logo = fs.readFileSync(`${raiz}img/logo-horizontal.svg`, 'utf8');
const fonte = (f) => 'data:font/woff2;base64,' + fs.readFileSync(`${raiz}fonts/${f}`).toString('base64');
const arte = (w, h, titulo, sub, logoW) => `<!DOCTYPE html><html><head><style>
@font-face { font-family: "Chakra Petch"; src: url("${fonte('chakra-petch-latin-700-normal.woff2')}"); font-weight: 700; }
@font-face { font-family: "Manrope"; src: url("${fonte('manrope-latin-wght-normal.woff2')}"); font-weight: 200 800; }
html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; }
body { position: relative; display: grid; align-content: center; justify-items: start; padding: 0 ${Math.round(w * .08)}px; box-sizing: border-box;
  background: radial-gradient(${Math.round(w * .55)}px ${Math.round(h * .9)}px at 82% 50%, rgb(34 211 238 / .20), transparent 70%), linear-gradient(160deg, #0E2350, #050B1F 70%); color: #E6F3FF; }
.logo svg { width: ${logoW}px; height: auto; display: block; }
h1 { font: 700 ${Math.round(h * .085)}px/1.1 "Chakra Petch", sans-serif; margin: ${Math.round(h * .06)}px 0 ${Math.round(h * .025)}px; max-width: 62%; }
p { font: 500 ${Math.round(h * .045)}px/1.35 Manrope, sans-serif; color: #9DB2D3; margin: 0; max-width: 58%; }
/* "dial" de canais: a assinatura visual do app (números grandes, o atual aceso) */
.dial { position: absolute; right: ${Math.round(w * .06)}px; top: 50%; transform: translateY(-50%); display: grid; gap: ${Math.round(h * .03)}px; }
.dial span { font: 700 ${Math.round(h * .07)}px/1 "Chakra Petch", sans-serif; color: rgb(157 178 211 / .45); text-align: right; letter-spacing: .04em; }
.dial span.on { color: #22D3EE; font-size: ${Math.round(h * .13)}px; text-shadow: 0 0 ${Math.round(h * .05)}px rgb(34 211 238 / .55); }
</style></head><body><div class="logo">${logo}</div><h1>${titulo}</h1><p>${sub}</p>
<div class="dial" aria-hidden="true"><span>101</span><span>200</span><span class="on">300</span><span>402</span><span>500</span></div></body></html>`;
async function render(nome, w, h, html) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${OUT}${nome}.png` });
  feitos.push(nome);
  await p.close();
}
if (CALMO) { await b.close(); srv?.kill(); console.log(`play-store (calmo): ${feitos.length} telas em ${OUT}`); process.exit(0); }
await render('feature-graphic-1024x500', 1024, 500, arte(1024, 500, 'TV ao vivo com canais do YouTube', 'Zapeie entre canais com programação contínua, guia e modo infantil.', 330));
await render('feature-graphic-es-1024x500', 1024, 500, arte(1024, 500, 'TV en vivo con canales de YouTube', 'Cambia de canal con programación continua, guía y modo infantil.', 330));
await render('tv-banner-1280x720', 1280, 720, arte(1280, 720, 'TV ao vivo com canais do YouTube', 'Programação contínua, guia e controle remoto.', 420));
fs.copyFileSync(`${raiz}img/icone-512.png`, `${OUT}icone-512.png`);
feitos.push('icone-512');
await b.close();
srv?.kill();
console.log(`play-store: ${feitos.length} imagens em ${OUT}`);
