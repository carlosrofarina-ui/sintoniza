// Verificação visual + axe + CSP dos recursos foco/ambiente/lembretes. Requer playwright + axe-core e servidor estático.
// Uso: BASE=http://localhost:8080/ SHOTS=/caminho [RELOGIO=2026-12-10T23:59:00Z] node tests/ui-recursos.mjs
// RELOGIO fixa o relógio da página (page.clock) no cenário de lembretes para reproduzir horários difíceis, como perto da meia-noite.
import { chromium } from 'playwright';
import fs from 'node:fs';
import { esperarTransicoes } from '../scripts/axe-estavel.mjs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
const RELOGIO = process.env.RELOGIO ? new Date(process.env.RELOGIO) : null;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };

async function axe(p, nome) {
  await p.addScriptTag({ content: axeSrc });
  await esperarTransicoes(p); // axe no estado final (scripts/axe-estavel.mjs)
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
    .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(nome, v.length ? v.join(' | ') : 'axe 0 violações', !v.length);
}

async function cenario(nome, url, vp, scheme, passos, { relogio = null } = {}) {
  // contexto com CSP real para console/CSP
  const ctx = await b.newContext({ viewport: vp, colorScheme: scheme, locale: 'pt-BR' });
  const p = await ctx.newPage(); const erros = [];
  if (relogio) await p.clock.setFixedTime(relogio);
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(2500);
  await passos(p);
  await p.screenshot({ path: `${OUT}/${nome}.png` });
  const csp = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  relatar(nome, `CSP ${csp.length}; erros de console: ${erros.filter((e) => !/youtube|ERR_|net::/i.test(e)).join(' / ') || 'nenhum'}`, !csp.length);
  // axe sem CSP (para injetar o script do axe), no mesmo estado
  const ca = await b.newContext({ viewport: vp, colorScheme: scheme, locale: 'pt-BR', bypassCSP: true });
  const pa = await ca.newPage(); if (relogio) await pa.clock.setFixedTime(relogio); await pa.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => {}); await pa.waitForTimeout(2500);
  await passos(pa); await axe(pa, nome);
  await ctx.close(); await ca.close();
}

const abrirFoco = async (p) => {
  await p.evaluate(() => localStorage.clear());
  await p.keyboard.press('Alt+Shift+F');
  await p.fill('#rec-nova', 'Revisar o capítulo 3'); await p.press('#rec-nova', 'Enter');
  await p.fill('#rec-nova', 'Responder e-mails'); await p.press('#rec-nova', 'Enter');
  await p.click('.rec-tarefas input[type=checkbox]');
  await p.click('.rec-acoes .botao-forte');
  await p.waitForTimeout(1200);
};

await cenario('foco-desktop-escuro', '?canal=lofi', { width: 1440, height: 900 }, 'dark', async (p) => {
  await abrirFoco(p);
  const titulo = await p.title();
  relatar('título da aba', titulo, /^▶ \d\d:\d\d · Foco/.test(titulo));
});
await cenario('foco-desktop-claro', '?canal=lofi', { width: 1440, height: 900 }, 'light', abrirFoco);
await cenario('foco-celular', '?canal=lofi', { width: 390, height: 844 }, 'light', abrirFoco);
await cenario('ambiente', '?canal=lofi', { width: 1440, height: 900 }, 'dark', async (p) => {
  await p.keyboard.press('Alt+Shift+A'); await p.waitForTimeout(600);
  relatar('ambiente ativo', await p.evaluate(() => document.querySelector('.moldura').className), await p.locator('.rec-amb').isVisible());
});
await cenario('ambiente-ocioso', '?canal=lofi', { width: 1440, height: 900 }, 'dark', async (p) => {
  await p.keyboard.press('Alt+Shift+A'); await p.mouse.move(10, 10); await p.waitForTimeout(3600);
  relatar('UI some sem mouse', 'rec-ocioso', await p.evaluate(() => document.querySelector('.moldura').classList.contains('rec-ocioso')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  relatar('Esc sai', 'ok', !(await p.locator('.rec-amb').isVisible()));
  await p.keyboard.press('Alt+Shift+A'); await p.waitForTimeout(300);
});
await cenario('lembretes', '', { width: 1440, height: 900 }, 'dark', async (p) => {
  await p.evaluate(() => localStorage.clear());
  // bloco que começa daqui a ≥ 10 min (o 1º futuro pode virar "atual" no meio do teste) e espera por estado, não por tempo
  // Perto da meia-noite o dia atual do guia pode não ter bloco futuro (CI às 23:47 e 23:55 UTC falhou): procura no dia
  // atual avançando a janela e, se não houver, passa para os dias seguintes (#guia-dias). Prova com RELOGIO=…T23:59:00Z.
  const achar = () => p.evaluate(() => [...document.querySelectorAll('.bloco.futuro:not(.live)')].map((e) => Number(e.dataset.col))
    .filter((c) => c > Date.now() + 10 * 60_000).sort((x, y) => x - y)[0]);
  let col = await achar();
  const dias = await p.locator('#guia-dias button').count();
  const hoje = await p.locator('#guia-dias button[aria-pressed="true"]').evaluate((b) => [...b.parentNode.children].indexOf(b)).catch(() => 0);
  for (let d = hoje; d < dias && col == null; d++) {
    if (d > hoje) { await p.locator('#guia-dias button').nth(d).click(); await p.waitForTimeout(300); col = await achar(); }
    for (let i = 0; i < 12 && col == null; i++) { await p.click('#guia-avancar'); await p.waitForTimeout(200); col = await achar(); }
  }
  relatar('bloco futuro achado', String(col), col != null);
  await p.locator(`.bloco.futuro[data-col="${col}"]`).first().click();
  await p.locator('.rec-lembrar').click();
  await p.waitForFunction(() => document.querySelector('.rec-lembrar')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 }).catch(() => {});
  relatar('lembrar-me', await p.locator('.rec-lembrar').getAttribute('aria-pressed'), (await p.locator('.rec-lembrar').getAttribute('aria-pressed')) === 'true');
  await p.locator('.rec-botoes [aria-haspopup=dialog]').click();
  await p.locator('.rec-lembretes li .botao').first().waitFor({ timeout: 5000 }).catch(() => {});
  relatar('lista', `${await p.locator('.rec-lembretes li').count()} item`, (await p.locator('.rec-lembretes li .botao').count()) === 1);
}, { relogio: RELOGIO });
// Regressão do job dist (main 8cba4d8): o rodapé [data-revelar] sobe de opacidade ao entrar na tela; axe no meio
// da transição acusava color-contrast falso. Rola até ele (dispara a revelação) e audita logo depois da espera.
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', bypassCSP: true });
  // observador da revelação atrasado de propósito (400 ms), como num runner lento: sem esperar a condição, o axe pega o meio
  await ctx.addInitScript(() => { const IO = window.IntersectionObserver; window.IntersectionObserver = class extends IO { constructor(cb, o) { super((es, io) => setTimeout(() => cb(es, io), 400), o); } }; });
  const p = await ctx.newPage(); await p.goto(BASE, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1500);
  // CPU 6× mais lenta (como no runner do CI): o IntersectionObserver demora a disparar depois da rolagem
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.addScriptTag({ content: axeSrc }); // axe já carregado: a auditoria começa logo depois da espera
  await p.evaluate(() => document.querySelector('.rodape').scrollIntoView({ block: 'end' }));
  await esperarTransicoes(p);
  const r = await p.evaluate(async () => ({ opacidade: getComputedStyle(document.querySelector('.rodape')).opacity,
    v: (await axe.run('.rodape', { runOnly: ['wcag2aa'] })).violations.map((x) => x.id) }));
  relatar('rodapé revelado: axe no estado final', `opacidade ${r.opacidade}, ${r.v.join(',') || '0 violações'}`, r.opacidade === '1' && !r.v.length);
  await ctx.close();
}
await cenario('kids-sem-recursos', '?modo=kids', { width: 1280, height: 900 }, 'light', async (p) => {
  relatar('kids sem recursos', 'nenhum botão/painel', !(await p.locator('.rec-botoes, .rec-foco').count()));
});
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
