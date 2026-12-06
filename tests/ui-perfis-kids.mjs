// Item 40 — perfis kids: criar PIN + perfil pela interface, "Quem vai assistir?", filtro por idade (e CH± só nos
// canais da idade), limite atingido (tempo semeado), hora de dormir (relógio falso 21:00), PIN errado → bloqueio,
// estender +15 com PIN. Em cada tela: nada sobre o iframe (iframe some), axe AA, CSP 0, console limpo.
// Capturas celular e TV: perfis, tempo esgotado, dormir, PIN.  Uso: BASE=… SHOTS=… node tests/ui-perfis-kids.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { sobreposicoes } from '../scripts/player-limpo.mjs';
import { hashPin, chaveDia, canaisDoPerfil } from '../js/perfis.js';
import { filtrarCanaisKids } from '../js/kids.js';

const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const PT = JSON.parse(fs.readFileSync(new URL('../data/grade.json', import.meta.url), 'utf8')).canais;
const kidsPT = filtrarCanaisKids(PT);

const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const TV = { viewport: { width: 1280, height: 720 }, userAgent: 'Mozilla/5.0 (Linux; Android 12; BRAVIA 4K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36 AFTMM' };
const TERCEIROS = /youtube|ERR_|net::|Failed to load resource|Permissions policy/i;
const assentar = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 300)))));

const SAL = 'teste-sal';
const PIN = { sal: SAL, hash: await hashPin('2468', SAL) };
const LIA = { id: 'plia', nome: 'Lia', avatar: 'foguete', faixa: '0-3', limiteMin: 30, dormir: null, acordar: '07:00' };
const TEO = { id: 'pteo', nome: 'Téo', avatar: 'gato', faixa: '10-12', limiteMin: null, dormir: '20:00', acordar: '07:00' };

/** Abre o modo kids com localStorage semeado (antes de qualquer script do site) e, opcionalmente, relógio fixo. */
async function abrir(vp, { semente = {}, hora = null, bypassCSP = false } = {}) {
  const ctx = await b.newContext({ colorScheme: 'dark', bypassCSP, ...vp });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('semeado')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('semeado', '1'); } }, semente);
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  if (hora) { const d = new Date(); d.setHours(...hora, 0, 0); await p.clock.install({ time: d }); }
  await p.goto(BASE + '?modo=kids', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20000 }).catch(() => {});
  if (hora) await p.clock.runFor(3000); else await p.waitForTimeout(1500);
  return { ctx, p, erros };
}
function conferirErros(nome, erros) {
  const csp = erros.filter((e) => /Content Security Policy|CSP/i.test(e));
  const outros = erros.filter((e) => !TERCEIROS.test(e) && !csp.includes(e));
  relatar(`${nome} CSP`, `${csp.length}`, !csp.length);
  relatar(`${nome} console`, outros.join(' / ') || 'sem erros', !outros.length);
}
/** Tela kids no lugar do vídeo: player oculto e nada sobre o iframe. axe AA no documento. */
async function auditar(nome, vp, opts) {
  const { ctx, p } = await abrir(vp, { ...opts, bypassCSP: true });
  const sob = await sobreposicoes(p);
  relatar(`${nome} player-limpo`, sob.join(', ') || 'nada sobre o iframe', !sob.length);
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
    .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(`${nome} axe`, v.join(' | ') || '0 violações', !v.length);
  await ctx.close();
}
const telaKids = (p) => p.evaluate(() => { const t = document.querySelector('.kids-tela'); return { visivel: !!t && !t.hidden, tipo: t?.dataset.tipo ?? '', videoOculto: document.querySelector('.tela-video').hidden, texto: t?.innerText ?? '' }; });

// ---------- 1. primeira vez: criar PIN e perfil pela interface ----------
{
  const { ctx, p, erros } = await abrir(CEL);
  await p.click('#perfis-abrir');
  // sem PIN ainda: o portão é a conta de sempre
  const conta = await p.textContent('.perfis-adulto label');
  const [, x, op, y] = conta.match(/(\d+)\s*([+×x*])\s*(\d+)/);
  await p.fill('.perfis-adulto input', String(op === '+' ? +x + +y : +x * +y)); await p.click('.perfis-adulto button[type=submit]');
  await p.waitForSelector('#pin-novo');
  await p.fill('#pin-novo', '1357'); await p.fill('#pin-repetir', '7531'); await p.click('.perfis-adulto button[type=submit]');
  relatar('PIN diferente recusado', await p.textContent('.perfis-erro'), /iguais/.test(await p.textContent('.perfis-erro')));
  await p.fill('#pin-repetir', '1357'); await p.click('.perfis-adulto button[type=submit]');
  await p.click('text=Novo perfil');
  await p.fill('#perfil-nome', 'Bia'); await p.click('.perfis-av-opcao:nth-child(2)'); await p.selectOption('#perfil-faixa', '0-3'); await p.selectOption('#perfil-limite', '60');
  await p.click('text=Salvar perfil');
  const st = await p.evaluate(() => ({ perfis: JSON.parse(localStorage.getItem('sintoniza:perfis')), pin: localStorage.getItem('sintoniza:pin') }));
  relatar('perfil salvo', JSON.stringify(st.perfis.map((x) => [x.nome, x.faixa, x.limiteMin])), st.perfis.length === 1 && st.perfis[0].limiteMin === 60);
  relatar('PIN só em hash', 'sem "1357" no storage', !st.pin.includes('1357') && /"hash":"[0-9a-f]{64}"/.test(st.pin));
  await p.click('text=Concluir'); await p.waitForLoadState('domcontentloaded'); await p.waitForSelector('.perfis-escolha', { timeout: 15000 });
  const q = await telaKids(p);
  relatar('Quem vai assistir?', q.texto.split('\n')[0], q.visivel && q.videoOculto && /Quem vai assistir/.test(q.texto));
  await assentar(p); await p.screenshot({ path: `${OUT}/perfis-celular.png` });
  await p.click('.perfis-escolha'); await p.waitForSelector('#perfil-atual', { timeout: 15000 });
  const ids = await p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  const esperado = canaisDoPerfil(kidsPT, { faixa: '0-3' }).map((c) => c.id);
  relatar('filtro por idade (0–3)', ids.join(','), ids.length === esperado.length && esperado.every((id) => ids.includes(id)) && !ids.includes('curiosos'));
  relatar('vídeo volta após escolher', 'tela-video visível', !(await telaKids(p)).videoOculto);
  conferirErros('criar perfil', erros);
  await ctx.close();
}

// ---------- 2. limite atingido (tempo semeado = 30 min) ----------
const hoje = chaveDia(new Date());
const esgotado = { 'sintoniza:pin': PIN, 'sintoniza:perfis': [LIA, TEO], 'sintoniza:perfil': 'plia', 'sintoniza:tempo': { dia: hoje, usado: { plia: 30 * 60_000 }, extra: {} } };
for (const [vp, sfx] of [[CEL, 'celular'], [TV, 'tv']]) {
  const { ctx, p, erros } = await abrir(vp, { semente: esgotado });
  const t = await telaKids(p);
  relatar(`tempo esgotado ${sfx}`, t.texto.split('\n')[0], t.visivel && t.tipo === 'tempo' && t.videoOculto && /acabou/.test(t.texto));
  relatar(`tempo esgotado ${sfx}: sem iframe tocando`, 'player oculto', await p.evaluate(() => { const f = document.querySelector('.tela-video iframe'); return !f || f.closest('.tela-video').hidden; }));
  await assentar(p); await p.screenshot({ path: `${OUT}/tempo-esgotado-${sfx}.png` });
  if (sfx === 'celular') {
    // PIN errado 5x → bloqueio de 1 min (dígitos nunca visíveis: type=password)
    await p.click('.kids-fim-pais button');
    relatar('PIN oculto', await p.getAttribute('.campo-pin', 'type'), (await p.getAttribute('.campo-pin', 'type')) === 'password');
    await assentar(p); await p.screenshot({ path: `${OUT}/pin-celular.png` });
    for (let i = 0; i < 5; i++) { await p.fill('.campo-pin', '0000'); await p.click('.perfis-adulto button[type=submit]'); await p.waitForTimeout(150); }
    relatar('bloqueio após 5 erros', await p.textContent('.perfis-erro'), /1 min/.test(await p.textContent('.perfis-erro')));
    await p.fill('.campo-pin', '2468'); await p.click('.perfis-adulto button[type=submit]'); await p.waitForTimeout(200);
    relatar('PIN certo também bloqueado durante o bloqueio', 'continua no portão', await p.isVisible('.campo-pin'));
    await ctx.close();
  } else {
    // TV: D-pad até "Área dos pais", PIN certo, +15 min
    relatar('TV: foco no botão dos pais', await p.evaluate(() => document.activeElement?.textContent), /pais/i.test(await p.evaluate(() => document.activeElement?.textContent ?? '')));
    await p.keyboard.press('Enter'); await p.waitForSelector('.campo-pin');
    await p.keyboard.type('2468'); await p.keyboard.press('Enter'); await p.waitForSelector('.kids-fim-opcoes');
    await assentar(p); await p.screenshot({ path: `${OUT}/pin-tv.png` });
    await p.keyboard.press('Enter'); // +15 min (focado)
    await p.waitForTimeout(800);
    const d = await telaKids(p);
    relatar('TV: +15 min com PIN volta ao vídeo', JSON.stringify(await p.evaluate(() => JSON.parse(localStorage.getItem('sintoniza:tempo')).extra)), !d.visivel && !d.videoOculto);
    conferirErros(`tempo ${sfx}`, erros);
    await ctx.close();
  }
}
await auditar('tempo esgotado', CEL, { semente: esgotado });

// ---------- 3. hora de dormir (relógio falso 21:00) ----------
const dormir = { 'sintoniza:pin': PIN, 'sintoniza:perfis': [LIA, TEO], 'sintoniza:perfil': 'pteo' };
for (const [vp, sfx] of [[CEL, 'celular'], [TV, 'tv']]) {
  const { ctx, p, erros } = await abrir(vp, { semente: dormir, hora: [21, 0] });
  const t = await telaKids(p);
  relatar(`dormir ${sfx}`, t.texto.split('\n')[0], t.visivel && t.tipo === 'dormir' && t.videoOculto && /Boa noite, Téo/.test(t.texto) && /07:00/.test(t.texto));
  await assentar(p); await p.screenshot({ path: `${OUT}/dormir-${sfx}.png` });
  conferirErros(`dormir ${sfx}`, erros);
  await ctx.close();
}
await auditar('dormir', TV, { semente: dormir, hora: [21, 0] });
{ // fora da janela: Téo (10–12) assiste; ES-like fallback não se aplica no PT (curiosos 6–12)
  const { ctx, p } = await abrir(CEL, { semente: dormir, hora: [15, 0] });
  const ids = await p.$$eval('.dial-botao', (bs) => bs.map((x) => x.dataset.id));
  relatar('10–12 à tarde: assiste, só canais da idade', ids.join(','), !(await telaKids(p)).visivel && ids.join() === canaisDoPerfil(kidsPT, { faixa: '10-12' }).map((c) => c.id).join());
  await ctx.close();
}

// ---------- 4. sair do kids pede o PIN (não a conta) ----------
{
  const { ctx, p } = await abrir(CEL, { semente: { ...dormir, 'sintoniza:perfil': 'plia' } });
  await p.click('#sair-kids');
  relatar('sair pede PIN', await p.textContent('#portao-pergunta'), /PIN/.test(await p.textContent('#portao-pergunta')) && (await p.getAttribute('#portao-resposta', 'type')) === 'password');
  await p.fill('#portao-resposta', '2468'); await p.click('#portao-form button[type=submit]'); await p.waitForURL((u) => !u.search.includes('modo=kids'), { timeout: 10000 }).catch(() => {});
  relatar('PIN certo sai do kids', p.url(), !p.url().includes('modo=kids'));
  await ctx.close();
}
await auditar('quem vai assistir', CEL, { semente: { 'sintoniza:pin': PIN, 'sintoniza:perfis': [LIA, TEO] } });
{
  const { ctx, p } = await abrir(TV, { semente: { 'sintoniza:pin': PIN, 'sintoniza:perfis': [LIA, TEO] } });
  await assentar(p); await p.screenshot({ path: `${OUT}/perfis-tv.png` });
  await ctx.close();
}

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo ok');
// Bloqueio sem PIN (tempo esgotado / dormir): roda no mesmo job do CI (job perfis-kids)
console.log('\n== tests/ui-perfis-bloqueio.mjs ==');
const bloqueio = spawnSync(process.execPath, [new URL('./ui-perfis-bloqueio.mjs', import.meta.url).pathname], { stdio: 'inherit', env: process.env });
process.exit(falhas || bloqueio.status !== 0 ? 1 : 0);
