// Safe areas (barras do sistema do Android/iOS): com insets simulados de verdade via CDP
// (Emulation.setSafeAreaInsetsOverride → env(safe-area-inset-*) reais), nada clicável pode ficar sob a
// barra de status nem sob a barra de navegação, em retrato e paisagem. Sem insets (navegador comum)
// o layout não muda. No app o WebView ainda ganha margens nativas (capacitor.config.json:
// android.adjustMarginsForEdgeToEdge = force); isto cobre o CSS.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-safe-area.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.BASE ?? 'http://127.0.0.1:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };

const CENARIOS = [
  { nome: 'retrato-gestos', vp: { width: 390, height: 844 }, insets: { top: 47, bottom: 34 } },
  { nome: 'retrato-3botoes', vp: { width: 390, height: 844 }, insets: { top: 32, bottom: 48 } },
  { nome: 'paisagem-3botoes', vp: { width: 844, height: 390 }, insets: { top: 24, left: 48, right: 48, bottom: 0 } },
];

// Clicáveis (fora do player) desenhados dentro da faixa de algum inset na posição de rolagem atual.
// Conteúdo que rola só conta no topo e no fim da página, onde não dá para tirá-lo de baixo da barra.
const invasores = (p, ins) => p.evaluate((ins) => {
  const H = innerHeight, W = innerWidth, achados = [];
  const t = ins.top ?? 0, bt = ins.bottom ?? 0, l = ins.left ?? 0, rt = ins.right ?? 0;
  const faixas = [['topo', 0, 0, W, t], ['fim', 0, H - bt, W, H], ['esquerda', 0, 0, l, H], ['direita', W - rt, 0, W, H]];
  for (const e of document.querySelectorAll('a, button, select, input, summary, [role="button"]')) {
    if (e.closest('.tela-video, .moldura iframe')) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const desc = e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '');
    let fixo = false; for (let a = e; a; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') { fixo = true; break; }
    const noTopo = scrollY <= 0, noFim = scrollY + H >= document.documentElement.scrollHeight - 1;
    for (const [nome, x0, y0, x1, y1] of faixas) {
      if (x1 <= x0 || y1 <= y0) continue;
      if ((nome === 'topo' && !fixo && !noTopo) || (nome === 'fim' && !fixo && !noFim)) continue;
      // parte do elemento dentro da faixa; conta só se o elemento está de fato desenhado ali (hit-test)
      const ix0 = Math.max(r.left, x0), iy0 = Math.max(r.top, y0), ix1 = Math.min(r.right, x1), iy1 = Math.min(r.bottom, y1);
      if (ix1 - ix0 < 2 || iy1 - iy0 < 2) continue;
      const alvo = document.elementFromPoint((ix0 + ix1) / 2, (iy0 + iy1) / 2);
      if (alvo && (alvo === e || e.contains(alvo))) achados.push(`${desc} sob a barra (${nome})`);
    }
  }
  return [...new Set(achados)].slice(0, 8);
}, ins);

const b = await chromium.launch();
for (const c of CENARIOS) {
  const ctx = await b.newContext({ viewport: c.vp, locale: 'pt-BR', hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.route(/youtube|ytimg|googlesyndication/, (r) => r.abort());
  const p = await ctx.newPage();
  const s = await ctx.newCDPSession(p);
  await s.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0, ...c.insets } });
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.dial-botao', { timeout: 20_000 }).catch(() => {});
  await p.waitForTimeout(800);
  const env = await p.evaluate(() => { const d = document.createElement('div'); d.style.paddingBottom = 'env(safe-area-inset-bottom)'; document.body.append(d); const v = getComputedStyle(d).paddingBottom; d.remove(); return v; });
  relatar(c.nome, `env(safe-area-inset-bottom) = ${env}`, env === `${c.insets.bottom ?? 0}px`);
  // topo da página
  let inv = await invasores(p, c.insets);
  relatar(c.nome, inv.length ? 'topo: ' + inv.join(' | ') : 'topo: nada sob as barras', !inv.length);
  await p.screenshot({ path: `${OUT}/safe-area-${c.nome}-topo.png` });
  // fim da página (abas de dia do guia, rodapé)
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await p.waitForTimeout(400);
  inv = await invasores(p, c.insets);
  relatar(c.nome, inv.length ? 'fim: ' + inv.join(' | ') : 'fim: nada sob as barras', !inv.length);
  await p.screenshot({ path: `${OUT}/safe-area-${c.nome}-fim.png` });
  // abas de dia do guia rolam até a vista sem ficar sob a barra de navegação
  await p.locator('#guia-dias').scrollIntoViewIfNeeded().catch(() => {});
  await p.evaluate(() => document.getElementById('guia-dias')?.scrollIntoView({ block: 'end' }));
  await p.waitForTimeout(300);
  const dias = await p.evaluate((ins) => { const r = document.getElementById('guia-dias')?.getBoundingClientRect(); return r && { fim: r.bottom, lim: innerHeight - (ins.bottom ?? 0), max: document.documentElement.scrollHeight - innerHeight - scrollY }; }, c.insets);
  if (dias) relatar(c.nome, `abas de dia: fim ${Math.round(dias.fim)} ≤ ${dias.lim} (ou dá para rolar mais: ${Math.round(dias.max)})`, dias.fim <= dias.lim + 0.5 || dias.max > 0);
  await p.screenshot({ path: `${OUT}/safe-area-${c.nome}-dias.png` });
  // avisos flutuantes (toasts, fixos no canto inferior) ficam acima da barra de navegação
  const toast = await p.evaluate(async (ins) => { const m = await import('./js/recursos/ui.js'); m.toast('teste de safe area', 5000); await new Promise((r) => setTimeout(r, 300));
    const r = document.querySelector('.rec-toast')?.getBoundingClientRect(); return r && { fim: r.bottom, lim: innerHeight - (ins.bottom ?? 0), dir: r.right, limD: innerWidth - (ins.right ?? 0) }; }, c.insets);
  if (c.vp.width > c.vp.height && toast && !toast.fim) relatar(c.nome, 'toast oculto no celular deitado (por design, css/recursos/app-tv.css)', true);
  else relatar(c.nome, toast ? `toast: fim ${Math.round(toast.fim)} ≤ ${toast.lim}, direita ${Math.round(toast.dir)} ≤ ${toast.limD}` : 'toast não apareceu', toast && toast.fim > 0 && toast.fim <= toast.lim && toast.dir <= toast.limD);
  await p.screenshot({ path: `${OUT}/safe-area-${c.nome}-toast.png` });
  await ctx.close();
}
// navegador comum: sem insets, env() = 0 e as regras com max() mantêm os valores de antes
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage(); await ctx.route(/youtube|ytimg/, (r) => r.abort());
await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
const pad = await p.evaluate(() => ({ topo: getComputedStyle(document.querySelector('.topo')).paddingTop, rodape: getComputedStyle(document.querySelector('.rodape')).paddingBottom }));
relatar('navegador', `sem insets: .topo padding-top ${pad.topo}, .rodape padding-bottom ${pad.rodape}`, pad.topo === '12px' && pad.rodape === '32px');
await p.screenshot({ path: `${OUT}/safe-area-navegador.png` });
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
