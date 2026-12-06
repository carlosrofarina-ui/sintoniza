// recurso:busca — Playwright: desktop ("/", combobox, sintonizar, futuro → Lembrar-me), celular 390 (lupa sem layout
// shift), kids (só canais kids), TV (?tv=1, D-pad), ES; axe 0 (claro/escuro), CSP 0, player-limpo.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-busca.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { sobreposicoes } from '../scripts/player-limpo.mjs';
import { esperarTransicoes } from '../scripts/axe-estavel.mjs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const DESK = { viewport: { width: 1440, height: 900 } };
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const TV = { viewport: { width: 1920, height: 1080 } };

async function abrir(ctxOpts, url, bypassCSP = false) {
  const ctx = await b.newContext({ locale: 'pt-BR', colorScheme: 'dark', bypassCSP, ...ctxOpts });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(1800);
  return { ctx, p, erros };
}
const ativo = (p) => p.evaluate(() => document.activeElement?.id || document.activeElement?.className);
const opcaoAtiva = (p) => p.evaluate(() => { const id = document.getElementById('busca-q').getAttribute('aria-activedescendant'); return id && document.getElementById(id)?.textContent; });
async function conferirCSP(nome, erros) {
  const c = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  const o = erros.filter((e) => !/youtube|ERR_|net::|Failed to load resource|Permissions policy/i.test(e) && !c.includes(e));
  relatar(`${nome} CSP`, `${c.length}`, !c.length);
  relatar(`${nome} console`, o.join(' / ') || 'sem erros', !o.length);
}
async function axeEPlayer(nome, ctxOpts, url, passos) {
  for (const scheme of ['dark', 'light']) {
    const { ctx, p } = await abrir({ ...ctxOpts, colorScheme: scheme }, url, true);
    await passos(p);
    const sob = await sobreposicoes(p);
    relatar(`${nome} ${scheme} player-limpo`, sob.join(', ') || 'nada sobre o iframe', !sob.length);
    await p.addScriptTag({ content: axeSrc });
    await esperarTransicoes(p); // axe no estado final (scripts/axe-estavel.mjs)
    const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
      .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
    relatar(`${nome} ${scheme} axe`, v.join(' | ') || '0 violações', !v.length);
    await ctx.close();
  }
}
const digitar = async (p, txt) => { await p.fill('#busca-q', ''); await p.type('#busca-q', txt); await p.waitForTimeout(350); };

// ---------- desktop ----------
{
  const { ctx, p, erros } = await abrir(DESK, '?canal=lofi');
  await p.locator('body').press('/');
  relatar('"/" foca a busca', await ativo(p), (await ativo(p)) === 'busca-q');
  await digitar(p, 'ciencia');
  const grupos = await p.locator('#busca-lista [role=group]').count();
  relatar('grupos Canais e Programas', `${grupos} grupos`, grupos === 2 && (await p.textContent('#busca-g-canais')) === 'Canais' && (await p.textContent('#busca-g-programas')) === 'Programas');
  relatar('aria-expanded', await p.getAttribute('#busca-q', 'aria-expanded'), (await p.getAttribute('#busca-q', 'aria-expanded')) === 'true');
  await p.keyboard.press('ArrowDown');
  relatar('↓ ativa a 1ª opção (aria-activedescendant)', await opcaoAtiva(p), /300/.test(await opcaoAtiva(p) ?? ''));
  await p.locator('#guia').screenshot({ path: `${OUT}/busca-desktop.png` });
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  relatar('Enter no canal sintoniza', await p.textContent('#canal-nome'), (await p.textContent('#canal-nome')) === 'Ciência & Universo' && (await ativo(p)) === 'busca-q');
  await digitar(p, '402');
  relatar('número exato primeiro', await p.locator('.busca-opcao').first().textContent(), /^402/.test(await p.locator('.busca-opcao').first().textContent()));
  // programa futuro → detalhe com Lembrar-me; Esc/fechar volta ao campo
  // título distintivo de um programa futuro tirado do próprio guia (não depende do volume da grade)
  const alvoFut = await p.evaluate(() => {
    const titulos = [...document.querySelectorAll('.grade .bloco .bloco-titulo')].map((e) => e.textContent.trim());
    const conta = (t) => titulos.filter((x) => x === t).length;
    return [...document.querySelectorAll('.grade .bloco.futuro:not(.live) .bloco-titulo')].map((e) => e.textContent.trim())
      .filter((t) => t.length >= 12 && conta(t) === 1).sort((x, y) => y.length - x.length)[0] ?? 'a';
  });
  await digitar(p, alvoFut);
  const futuro = p.locator('.busca-opcao:has(.busca-selo-depois)').first();
  const tituloFut = await futuro.locator('.busca-titulo').textContent();
  await futuro.click(); await p.waitForTimeout(300);
  relatar('programa futuro → detalhe com Lembrar-me', tituloFut, (await p.textContent('.detalhe-titulo')) === tituloFut && (await p.locator('#guia-detalhe .rec-lembrar').count()) === 1 && (await ativo(p)).includes('rec-lembrar'));
  await p.click('.detalhe-fechar');
  relatar('fechar o detalhe devolve o foco ao campo', await ativo(p), (await ativo(p)) === 'busca-q');
  // programa no ar → sintoniza
  await digitar(p, 'lofi radio');
  const agoraOp = p.locator('.busca-opcao:has(.busca-selo-aovivo), .busca-opcao:has(.busca-selo-agora)').first();
  const canalAlvo = (await agoraOp.locator('.busca-meta').textContent()).match(/Canal \d+ ([^·]+)/)?.[1].trim();
  await agoraOp.click(); await p.waitForTimeout(700);
  relatar('programa no ar sintoniza o canal', `${canalAlvo} → ${await p.textContent('#canal-nome')}`, (await p.textContent('#canal-nome')) === canalAlvo);
  await digitar(p, 'zzqxw');
  relatar('sem resultado', await p.textContent('.busca-vazio'), /Nada encontrado/.test(await p.textContent('.busca-vazio')) && (await p.getAttribute('#busca-q', 'aria-expanded')) === 'false');
  await p.keyboard.press('Escape');
  relatar('Esc limpa', `"${await p.inputValue('#busca-q')}"`, (await p.inputValue('#busca-q')) === '');
  await conferirCSP('desktop', erros);
  await ctx.close();
}
await axeEPlayer('desktop', DESK, '?canal=lofi', async (p) => { await p.locator('body').press('/'); await digitar(p, 'musica'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); });

// ---------- celular 390 ----------
{
  const { ctx, p, erros } = await abrir(CEL, '?canal=dev');
  await p.locator('#guia').scrollIntoViewIfNeeded();
  const antes = await p.evaluate(() => [document.querySelector('.guia-topo').getBoundingClientRect().height, document.getElementById('filtros').getBoundingClientRect().top]);
  await p.click('.busca-abrir'); await p.waitForTimeout(200);
  const depois = await p.evaluate(() => [document.querySelector('.guia-topo').getBoundingClientRect().height, document.getElementById('filtros').getBoundingClientRect().top]);
  relatar('lupa abre o campo sem layout shift', `${JSON.stringify(antes)} → ${JSON.stringify(depois)}`, antes[0] === depois[0] && Math.abs(antes[1] - depois[1]) < 1 && (await ativo(p)) === 'busca-q');
  await digitar(p, 'peppa');
  await p.screenshot({ path: `${OUT}/busca-celular-390.png` });
  const alt = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.busca-opcao, .busca-abrir, .busca-fechar')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height)));
  relatar('alvos ≥ 48px', `${alt}px`, alt >= 48);
  await p.click('.busca-fechar');
  relatar('fechar recolhe e devolve o foco à lupa', await ativo(p), (await ativo(p)).includes('busca-abrir') && !(await p.locator('#busca-q').isVisible()));
  await conferirCSP('celular', erros);
  await ctx.close();
}
await axeEPlayer('celular', CEL, '?canal=dev', async (p) => { await p.click('.busca-abrir'); await digitar(p, 'ciencia'); });

// ---------- kids: só canais kids ----------
{
  const { ctx, p } = await abrir(DESK, '?modo=kids');
  await p.locator('body').press('/'); await digitar(p, 'ciencia');
  const canais = await p.locator('#busca-lista .busca-num').allTextContents();
  const metas = await p.locator('#busca-lista .busca-meta').allTextContents();
  relatar('kids: nenhum canal/programa fora do kids', `${canais.join(',')} | ${metas.slice(0, 3).join(' / ')}`, canais.every((n) => +n < 200) && metas.every((m) => !/Canal [2-9]\d\d/.test(m)));
  await ctx.close();
}

// ---------- ES ----------
{
  const { ctx, p } = await abrir({ ...DESK, locale: 'es' }, '?lang=es');
  await p.locator('body').press('/'); await digitar(p, 'ciencia');
  relatar('ES', `${await p.getAttribute('#busca-q', 'placeholder')} | ${await p.textContent('#busca-g-canais')}`, (await p.getAttribute('#busca-q', 'placeholder')) === 'Buscar canal, programa o creador' && (await p.textContent('#busca-g-canais')) === 'Canales');
  await ctx.close();
}

// ---------- TV: D-pad ----------
{
  const { ctx, p, erros } = await abrir(TV, '?tv=1&canal=lofi');
  // do player até o campo só com setas
  const caminho = [];
  for (let i = 0; i < 30 && (await ativo(p)) !== 'busca-q'; i++) { await p.keyboard.press('ArrowDown'); caminho.push(await ativo(p)); if (i === 0) await p.keyboard.press('ArrowRight'); }
  if ((await ativo(p)) !== 'busca-q') for (let i = 0; i < 30 && (await ativo(p)) !== 'busca-q'; i++) { await p.keyboard.press('ArrowRight'); caminho.push(await ativo(p)); }
  relatar('TV: D-pad chega ao campo de busca', caminho.slice(-6).join(' → '), (await ativo(p)) === 'busca-q');
  relatar('TV: input type=search (teclado na tela)', await p.getAttribute('#busca-q', 'type'), (await p.getAttribute('#busca-q', 'type')) === 'search');
  await p.keyboard.type('jazz'); await p.waitForTimeout(350);
  await p.keyboard.press('ArrowDown');
  relatar('TV: ↓ entra nos resultados', await opcaoAtiva(p), /402/.test(await opcaoAtiva(p) ?? ''));
  await p.screenshot({ path: `${OUT}/busca-tv.png` });
  const fora = await p.evaluate(() => { const r = document.getElementById('busca-resultados').getBoundingClientRect(); return r.left < innerWidth * 0.05 - 1 || r.right > innerWidth * 0.95 + 1 ? `${r.left}-${r.right}` : ''; });
  relatar('TV: resultados dentro do overscan', fora || 'ok', !fora);
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  relatar('TV: OK sintoniza e o foco fica no campo', `${await p.textContent('#canal-nome')} / ${await ativo(p)}`, (await p.textContent('#canal-nome')) === 'Jazz & Chill' && (await ativo(p)) === 'busca-q');
  await p.keyboard.press('ArrowUp');
  relatar('TV: ↑ sem opção ativa sai do campo', await ativo(p), (await ativo(p)) !== 'busca-q');
  await p.focus('#busca-q'); await p.keyboard.press('Escape'); // limpa o texto
  relatar('TV: Voltar no campo primeiro limpa', `"${await p.inputValue('#busca-q')}" foco=${await ativo(p)}`, (await p.inputValue('#busca-q')) === '' && (await ativo(p)) === 'busca-q');
  await p.keyboard.press('Escape');
  relatar('TV: Voltar de novo vai ao player', await ativo(p), (await ativo(p)) === 'moldura');
  await conferirCSP('tv', erros);
  await ctx.close();
}
await axeEPlayer('tv', TV, '?tv=1&canal=lofi', async (p) => { await p.focus('#busca-q'); await digitar(p, 'jazz'); await p.keyboard.press('ArrowDown'); });

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
