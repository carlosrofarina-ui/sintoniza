// recurso:app-tv — D-pad em ?tv=1 (foco EPG → player → CH±; Enter sintoniza), Voltar, axe, CSP, player-limpo,
// e screenshots TV 1920x1080 + celular 390 em pé/deitado. Requer playwright + axe-core e servidor estático.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-app-tv.mjs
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
const ativo = (p) => p.evaluate(() => { const e = document.activeElement; return e.id || e.className || e.tagName; });

async function abrir(vp, url, extra = {}, bypassCSP = false) {
  const ctx = await b.newContext({ viewport: vp, locale: 'pt-BR', colorScheme: 'dark', bypassCSP, ...extra });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(2000);
  return { ctx, p, erros };
}
async function conferir(nome, p, erros) {
  const csp = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  relatar(`${nome} CSP`, `${csp.length} violação(ões)${csp.length ? ': ' + csp.join(' / ') : ''}`, !csp.length);
  const outros = erros.filter((e) => !/youtube|ERR_|net::|Failed to load resource|Permissions policy violation/i.test(e));
  relatar(`${nome} console`, outros.join(' / ') || 'sem erros', !outros.length);
}
async function axeEPlayer(nome, vp, url, extra, passos = async () => {}) {
  const { ctx, p } = await abrir(vp, url, extra, true);
  await passos(p);
  const sob = await sobreposicoes(p);
  relatar(`${nome} player-limpo`, sob.length ? sob.join(', ') : 'nada sobre o iframe', !sob.length);
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
    .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(`${nome} axe`, v.length ? v.join(' | ') : '0 violações', !v.length);
  await ctx.close();
}

// ---------- TV 1920x1080, D-pad ----------
const TV = { width: 1920, height: 1080 };
{
  const { ctx, p, erros } = await abrir(TV, '?tv=1&canal=lofi');
  relatar('classe modo-tv', 'html.modo-tv', await p.evaluate(() => document.documentElement.classList.contains('modo-tv')));
  relatar('começa no player', await ativo(p), await p.evaluate(() => document.activeElement?.classList.contains('moldura')));
  const fonte = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  relatar('fontes maiores', `${fonte}px`, fonte >= 18);
  const pad = await p.evaluate(() => getComputedStyle(document.body).paddingLeft);
  relatar('overscan 5%', pad, Math.abs(parseFloat(pad) - 96) < 1);
  await p.screenshot({ path: `${OUT}/app-tv-1920.png` });

  // EPG: entra no guia e sintoniza com Enter
  await p.focus('.grade [tabindex="0"]');
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
  const linha = await p.evaluate(() => document.activeElement.closest('[data-linha]')?.dataset.linha);
  const urlAntes = p.url();
  // ← até a coluna de canais (sempre sintoniza com Enter)
  for (let i = 0; i < 8 && !(await p.evaluate(() => document.activeElement.classList.contains('canal'))); i++) await p.keyboard.press('ArrowLeft');
  await p.screenshot({ path: `${OUT}/app-tv-foco-epg-canal.png` });
  await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  relatar('Enter no EPG sintoniza', `linha ${linha}: ${urlAntes} → ${p.url()}`, p.url() !== urlAntes);

  // EPG → player: ↑ até sair do guia e chegar à moldura
  await p.focus('.grade [tabindex="0"]');
  const caminho = [];
  for (let i = 0; i < 25 && !(await p.evaluate(() => document.activeElement.classList.contains('moldura'))); i++) { await p.keyboard.press('ArrowUp'); caminho.push(await ativo(p)); }
  relatar('EPG → player por ↑', caminho.join(' → '), await p.evaluate(() => document.activeElement.classList.contains('moldura')));
  await p.screenshot({ path: `${OUT}/app-tv-foco-player.png` });

  // player: ↑ = CH+
  const nome0 = await p.textContent('#canal-nome');
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(700);
  const nome1 = await p.textContent('#canal-nome');
  relatar('↑ no player = CH+', `${nome0} → ${nome1}`, nome0 !== nome1);
  relatar('foco segue no player', await ativo(p), await p.evaluate(() => document.activeElement.classList.contains('moldura')));

  // player → CH+ (→) e Enter troca de canal
  await p.keyboard.press('ArrowRight');
  relatar('→ no player foca CH+', await ativo(p), await p.evaluate(() => document.activeElement.id === 'ch-mais'));
  await p.screenshot({ path: `${OUT}/app-tv-foco-ch.png` });
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const nome2 = await p.textContent('#canal-nome');
  relatar('Enter no CH+ sintoniza', `${nome1} → ${nome2}`, nome2 !== nome1);
  await p.keyboard.press('ArrowLeft'); // dentro da faixa, para o lado
  const lado = await ativo(p);
  relatar('← no CH+ anda pela faixa', lado, await p.evaluate(() => document.activeElement.id !== 'ch-mais' && !!document.activeElement.closest('.faixa-tv')));

  // Voltar (Esc) → player
  await p.keyboard.press('Escape');
  relatar('Voltar = volta ao player', await ativo(p), await p.evaluate(() => document.activeElement.classList.contains('moldura')));
  // ↓ a partir do CH− leva à barra de controles
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowDown');
  relatar('↓ do CH− desce para os controles', await ativo(p), await p.evaluate(() => !!document.activeElement.closest('.barra-ctrl, .controles, .faixa-acoes')));
  await conferir('tv', p, erros);
  await ctx.close();
}
// ---------- EPG legível a 3 m: opacidade efetiva ≥ 0.95 e contraste AA com o foco no guia ----------
{
  const { ctx, p } = await abrir(TV, '?tv=1&canal=lofi', {}, true);
  // medido logo após o salto de foco (como o D-pad faz): nada de fade-in/véu enquanto o guia aparece
  await p.evaluate(() => scrollTo(0, 0));
  await p.focus('.grade [tabindex="0"]'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  const op = await p.evaluate(() => {
    const efetiva = (e) => { let o = 1; for (; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
    const alvos = [...document.querySelectorAll('#guia, #guia h2, .grade .canal, .grade .bloco-texto, .filtros .botao')].filter((e) => e.getClientRects().length);
    const min = Math.min(...alvos.map(efetiva)); return { n: alvos.length, min };
  });
  relatar('EPG opacidade efetiva ≥ 0.95', JSON.stringify(op), op.n > 10 && op.min >= 0.95);
  await p.screenshot({ path: `${OUT}/app-tv-foco-epg.png` });
  await p.addScriptTag({ content: axeSrc });
  const cc = await p.evaluate(async () => (await axe.run({ include: [['#guia']] }, { runOnly: ['color-contrast'] }))
    .violations.flatMap((x) => x.nodes.slice(0, 5).map((n) => n.target.join(' '))));
  relatar('EPG contraste AA (axe color-contrast)', cc.length ? cc.join(', ') : '0 violações', !cc.length);
  await ctx.close();
}

// ---------- guia na TV: janela de tempo centrada no agora (também perto da meia-noite) ----------
for (const [rot, hora] of [['agora', null], ['23:50', [23, 50]], ['00:20', [0, 20]], ['15:00', [15, 0]]]) {
  const ctx = await b.newContext({ viewport: TV, locale: 'pt-BR', colorScheme: 'dark' });
  const p = await ctx.newPage();
  if (hora) { const d = new Date(); d.setHours(...hora, 0, 0); await p.clock.install({ time: d }); }
  await p.goto(BASE + '?tv=1&canal=lofi', { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(2000);
  if (hora) await p.clock.runFor(3000); // relógio falso: deixa os timers/rAF do guia rodarem
  const blocos = await p.locator('.bloco').count();
  relatar(`guia desenhado (${rot})`, `${blocos} blocos`, blocos > 50);
  const pos = await p.evaluate(() => {
    const r = document.querySelector('.grade-rolagem').getBoundingClientRect(), col = document.querySelector('.regua-canto').getBoundingClientRect().width;
    const x = document.querySelector('.agulha').getBoundingClientRect().left;
    return Math.round(((x - r.left - col) / (r.width - col)) * 100);
  });
  relatar(`guia centraliza o agora (${rot})`, `agulha a ${pos}% da janela visível`, pos >= 40 && pos <= 60);
  if (hora) await p.evaluate(() => document.querySelector(".grade-rolagem").scrollIntoView({ block: "center" }));
  if (hora) await p.screenshot({ path: `${OUT}/app-tv-guia-${rot.replace(':', '')}.png` });
  await ctx.close();
}

// ---------- modo cinema por D-pad (botão na faixa) e Voltar sai dele ----------
{
  const { ctx, p, erros } = await abrir(TV, '?tv=1&canal=lofi');
  await p.focus('.moldura'); await p.keyboard.press('ArrowRight');
  for (let i = 0; i < 6 && (await ativo(p)) !== 'cinema'; i++) await p.keyboard.press('ArrowLeft');
  relatar('D-pad chega ao botão do modo cinema', await ativo(p), (await ativo(p)) === 'cinema');
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  relatar('Enter liga o modo cinema', 'body.em-cinema', await p.evaluate(() => document.body.classList.contains('em-cinema')));
  await p.screenshot({ path: `${OUT}/app-tv-cinema.png` });
  await p.keyboard.press('ArrowUp');
  relatar('cinema: ↑ volta ao player', await ativo(p), await p.evaluate(() => document.activeElement.classList.contains('moldura')));
  await p.keyboard.press('ArrowRight');
  relatar('cinema: → no player = CH+', await ativo(p), (await ativo(p)) === 'ch-mais');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  relatar('Voltar sai do modo cinema', 'sem em-cinema', !(await p.evaluate(() => document.body.classList.contains('em-cinema'))));
  await conferir('tv-cinema', p, erros);
  await ctx.close();
}
await axeEPlayer('tv-cinema', TV, '?tv=1&canal=lofi', {}, async (p) => { await p.click('#cinema'); await p.waitForTimeout(400); });

// ---------- kids na TV: cadeado alcançável pelo D-pad; CH± seguem no ←/→ ----------
{
  const { ctx, p, erros } = await abrir(TV, '?tv=1&modo=kids');
  await p.focus('.moldura'); await p.keyboard.press('ArrowLeft');
  relatar('kids: ← no player = CH−', await ativo(p), (await ativo(p)) === 'ch-menos');
  for (let i = 0; i < 6 && (await ativo(p)) !== 'trava-kids'; i++) await p.keyboard.press('ArrowRight');
  relatar('D-pad chega ao cadeado', await ativo(p), (await ativo(p)) === 'trava-kids');
  await p.screenshot({ path: `${OUT}/app-tv-kids-cadeado.png` });
  await conferir('tv-kids', p, erros);
  await ctx.close();
}
await axeEPlayer('tv', TV, '?tv=1&canal=lofi', {}, async (p) => { await p.keyboard.press('ArrowRight'); });
await axeEPlayer('tv-kids', TV, '?tv=1&modo=kids', {});

// ---------- Celular 390: em pé e deitado ----------
const cel = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
for (const [nome, vp] of [['celular-em-pe', { width: 390, height: 844 }], ['celular-deitado', { width: 844, height: 390 }]]) {
  const { ctx, p, erros } = await abrir(vp, '?canal=lofi', cel);
  await p.screenshot({ path: `${OUT}/app-${nome}.png` });
  relatar(`${nome} sem modo-tv`, 'ok', !(await p.evaluate(() => document.documentElement.classList.contains('modo-tv'))));
  const r = await p.evaluate(() => { const e = document.querySelector('.tela-video').getBoundingClientRect(); return { w: e.width, h: e.height }; });
  if (nome === 'celular-deitado') relatar('deitado: player ocupa a tela', JSON.stringify(r), r.w >= 840 && r.h >= 388);
  else {
    const pequenos = await p.evaluate(() => [...document.querySelectorAll('.botao, select')].filter((e) => e.checkVisibility() && !e.closest('[hidden], .sr')).map((e) => [e.id || e.className, e.getBoundingClientRect().height]).filter(([, h]) => h > 0 && h < 47.5));
    relatar('toques ≥ 48px', pequenos.length ? JSON.stringify(pequenos.slice(0, 5)) : 'todos', !pequenos.length);
  }
  await conferir(nome, p, erros);
  await ctx.close();
  await axeEPlayer(nome, vp, '?canal=lofi', cel);
}

// ---------- theme-color acompanha o tema ----------
{
  const { ctx, p } = await abrir({ width: 1280, height: 800 }, '');
  await p.click('#tema'); await p.waitForTimeout(100);
  const cor = await p.getAttribute('meta[name="theme-color"]', 'content');
  const tema = await p.evaluate(() => document.documentElement.dataset.tema);
  relatar('theme-color segue o tema', `${tema}: ${cor}`, cor === (tema === 'claro' ? '#EEF3FA' : '#050B1F'));
  await ctx.close();
}
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
