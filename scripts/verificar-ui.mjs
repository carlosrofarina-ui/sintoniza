// Verificação visual + axe + CSP + nada sobre o player do YouTube (scripts/player-limpo.mjs). Requer: npm i -D playwright axe-core; servidor em :8080.
// Uso: SHOTS=/caminho node scripts/verificar-ui.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import { sobreposicoes } from './player-limpo.mjs';
import { esperarTransicoes } from './axe-estavel.mjs';
const axe = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const OUT = process.env.SHOTS ?? 'shots';
const base = process.env.BASE ?? 'http://localhost:8080/';
const casos = [
  { nome: 'desktop-claro', url: base, vp: { width: 1440, height: 900 }, scheme: 'light' },
  { nome: 'desktop-escuro', url: base, vp: { width: 1440, height: 900 }, scheme: 'dark' },
  { nome: 'celular', url: base + '?canal=lofi', vp: { width: 390, height: 844 }, scheme: 'light', mobile: true },
  { nome: 'kids', url: base + '?modo=kids', vp: { width: 1280, height: 900 }, scheme: 'light' },
  { nome: 'kids-celular-escuro', url: base + '?modo=kids', vp: { width: 390, height: 844 }, scheme: 'dark', mobile: true },
  { nome: 'epg-categorias', url: base + '?canal=cozinha', vp: { width: 1440, height: 900 }, scheme: 'dark', rolar: '#guia' },
  { nome: 'epg-categorias-celular', url: base + '?canal=games', vp: { width: 390, height: 844 }, scheme: 'dark', mobile: true, rolar: '#guia' },
  { nome: 'canal-ambient-live', url: base + '?canal=ambient', vp: { width: 1440, height: 900 }, scheme: 'light' },
  { nome: 'canal-24h-ao-vivo', url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'dark' },
  { nome: 'saude', url: base + 'saude.html', vp: { width: 1280, height: 900 }, scheme: 'dark' },
  { nome: 'privacidade', url: base + 'privacidade.html', vp: { width: 1280, height: 900 }, scheme: 'dark' },
  { nome: 'termos-claro-celular', url: base + 'termos.html', vp: { width: 390, height: 844 }, scheme: 'light', mobile: true },
  { nome: 'criadores', url: base + 'criadores.html', vp: { width: 1280, height: 900 }, scheme: 'light' },
  { nome: 'saude-claro-celular', url: base + 'saude.html', vp: { width: 390, height: 844 }, scheme: 'light', mobile: true },
  // vídeos inexistentes no ar: o IFrame dá erro e o player pula para o próximo item com aviso
  { nome: 'player-erro-pula', url: base + '?canal=dev', vp: { width: 1440, height: 900 }, scheme: 'dark', aguardar: '.aviso-player:not([hidden])', grade: (g) => quebrar(g, 'dev', 3) },
  // Conformidade YouTube: estados com OSD/painéis — o teste de sobreposição roda em todos os casos
  { nome: 'zapping-osd', url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'dark', passos: async (p) => { await p.focus('.moldura'); await p.keyboard.press('3'); await p.waitForTimeout(300); } },
  { nome: 'troca-canal', url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'dark', passos: async (p) => { await p.click('#ch-mais'); await p.waitForTimeout(120); }, conferirApos: 1200 },
  // recurso:ch-faixa — CH± na faixa abaixo do vídeo (celular), troca por toque
  { nome: 'ch-faixa-celular', url: base + '?canal=kids', vp: { width: 390, height: 844 }, scheme: 'dark', mobile: true, passos: async (p) => { await p.click('#ch-mais'); await p.waitForTimeout(120); }, conferirApos: 1200 },
  { nome: 'ch-faixa-osd-360', url: base + '?canal=kids', vp: { width: 360, height: 780 }, scheme: 'dark', mobile: true, passos: async (p) => { await p.focus('.moldura'); await p.keyboard.press('1'); await p.waitForTimeout(300); } },
  { nome: 'ch-faixa-erro-celular', url: base + '?canal=dev', vp: { width: 390, height: 844 }, scheme: 'dark', mobile: true, aguardar: '.aviso-player:not([hidden])', grade: (g) => quebrar(g, 'dev', 3) },
  { nome: 'modo-foco', url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'dark', passos: async (p) => { await p.keyboard.press('Alt+Shift+F'); await p.waitForTimeout(500); } },
  { nome: 'modo-foco-celular', url: base + '?canal=lofi', vp: { width: 390, height: 844 }, scheme: 'light', mobile: true, passos: async (p) => { await p.keyboard.press('Alt+Shift+F'); await p.waitForTimeout(500); } },
  { nome: 'modo-ambiente', url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'dark', passos: async (p) => { await p.keyboard.press('Alt+Shift+A'); await p.waitForTimeout(800); } },
  { nome: 'selo-14', url: base + '?canal=games', vp: { width: 1440, height: 900 }, scheme: 'dark' },
  // trava infantil (kids): nada sobre o player com a trava ativa nem com o diálogo de ativação aberto
  { nome: 'trava-kids-dialogo-celular', url: base + '?modo=kids', vp: { width: 390, height: 844 }, scheme: 'light', mobile: true, passos: async (p) => { await p.click('#trava-kids'); await p.click('.trava-dica summary'); await p.waitForTimeout(300); } },
  { nome: 'trava-kids-celular', url: base + '?modo=kids', vp: { width: 390, height: 844 }, scheme: 'dark', mobile: true, passos: travarKids, conferir: chNaTrava },
  { nome: 'trava-kids', url: base + '?modo=kids', vp: { width: 1280, height: 900 }, scheme: 'light', passos: travarKids },
  { nome: 'modo-cinema', janela: true, url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'dark', passos: async (p) => { await p.click('#cinema'); await p.waitForTimeout(500); } },
  { nome: 'modo-cinema-claro', janela: true, url: base + '?canal=lofi', vp: { width: 1440, height: 900 }, scheme: 'light', passos: async (p) => { await p.keyboard.press('Alt+Shift+C'); await p.waitForTimeout(500); } },
  { nome: 'modo-cinema-celular', janela: true, url: base + '?canal=lofi', vp: { width: 390, height: 844 }, scheme: 'dark', mobile: true, passos: async (p) => { await p.click('#cinema'); await p.waitForTimeout(500); } },
  { nome: 'modo-cinema-kids', janela: true, url: base + '?modo=kids', vp: { width: 390, height: 844 }, scheme: 'light', mobile: true, passos: async (p) => { await p.click('#cinema'); await p.waitForTimeout(500); } },
  { nome: 'player-sem-sinal', url: base + '?canal=dev', vp: { width: 1440, height: 900 }, scheme: 'dark', grade: (g) => quebrar(g, 'dev', Infinity) },
];
// recurso:ch-faixa — o centro de cada botão CH± tem de ser o próprio botão (nada por cima, nada cortado)
async function chLivres(p) {
  return p.evaluate(() => ['#ch-menos', '#ch-mais'].flatMap((s) => {
    const b = document.querySelector(s); if (!b || !b.closest('.faixa-tv') || b.closest('[inert]')) return []; // trava infantil: CH± inertes de propósito
    const r = b.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return [];
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const e = document.elementFromPoint(x, y);
    const fora = r.left < 0 || r.right > innerWidth;
    return (!e || !b.contains(e) || fora) ? [`${s} coberto/cortado por ${e ? e.tagName.toLowerCase() + '.' + [...e.classList].join('.') : 'nada'}`] : [];
  }));
}
// trava ativa: CH± clicáveis trocam só entre canais kids (faixa 1xx); qualquer outro botão continua inerte
// (exceto a sugestão do OSD "sem sinal", dentro do player: ela só leva a outro canal kids)
async function chNaTrava(p) {
  const prob = [];
  const num = () => p.evaluate(() => Number((document.getElementById('canal-numero').textContent.match(/\d+/) ?? [NaN])[0]));
  const antes = await num();
  for (let i = 0; i < 3; i++) { await p.click('#ch-mais', { timeout: 3000 }).catch((e) => prob.push('trava: clique em CH+ falhou: ' + e.message.split('\n')[0])); await p.waitForTimeout(300);
    const n = await num(); if (!(n >= 100 && n <= 199)) prob.push(`trava: CH+ foi para canal não-kids ${n}`); }
  if (await num() === antes && !prob.length) { /* 3 cliques com ≥ 4 canais kids: não volta ao início, deve ter mudado */ prob.push('trava: CH+ não trocou de canal'); }
  const vivos = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.checkVisibility() && !b.closest('[inert]') && !['ch-menos', 'ch-mais', 'trava-kids'].includes(b.id) && !b.classList.contains('trava-conta') && !b.closest('dialog') && !b.closest('.sem-sinal-osd')).map((b) => b.id || b.className));
  if (vivos.length) prob.push('trava: botões não inertes: ' + vivos.join(', '));
  const st = await p.evaluate(() => document.querySelector('.trava-acoes [role=status]')?.textContent ?? '');
  if (!/Canal \d+/.test(st)) prob.push('trava: troca de canal não anunciada');
  return prob;
}
async function travarKids(p) { await p.click('#trava-kids'); await p.click('.trava-dlg button[value=travar]'); await p.waitForTimeout(500); }
function quebrar(g, id, n) { // troca os n primeiros itens a partir do que está no ar por IDs inexistentes
  const c = g.canais.find((x) => x.id === id);
  c.episodios.forEach((e, i) => { if (i < n || n === Infinity) e.videoId = `zzzzzzzz${String(i).padStart(3, '0')}`; });
  c.deslocamento = Math.floor((Date.now() - Date.parse(g.epoca)) / 1000) % c.episodios.reduce((s, e) => s + e.duracao, 0);
  return g;
}
async function rotear(p, c) {
  if (!c.grade) return;
  await p.route('**/data/grade.json*', async (r) => { const res = await r.fetch(); const g = c.grade(await res.json()); await r.fulfill({ response: res, json: g }); });
}
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
for (const c of casos.filter((x) => !process.env.SO || x.nome.includes(process.env.SO))) { // SO=trava roda só esses
  const ctx = await b.newContext({ viewport: c.vp, colorScheme: c.scheme, isMobile: !!c.mobile, deviceScaleFactor: 1, locale: 'pt-BR' });
  const p = await ctx.newPage();
  const erros = [];
  // O iframe do YouTube pede a API compute-pressure, que não delegamos (allow=): o Chrome loga a violação
  // de Permissions-Policy no documento pai de forma intermitente. É do player de terceiros, não do site.
  const TERCEIROS = [/^Permissions policy violation: compute-pressure is not allowed in this document\.$/];
  p.on('console', (m) => { if (m.type() === 'error' && !TERCEIROS.some((r) => r.test(m.text()))) erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await rotear(p, c);
  if (c.aguardar) { await p.goto(c.url).catch(() => {}); await p.waitForSelector(c.aguardar, { timeout: 30000 }).catch(() => erros.push('não apareceu: ' + c.aguardar)); await p.waitForTimeout(500); }
  else { await p.goto(c.url, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(6000); }
  if (c.passos) await c.passos(p);
  if (c.rolar) await p.locator(c.rolar).screenshot({ path: `${OUT}/${c.nome}.png` });
  else await p.screenshot({ path: `${OUT}/${c.nome}.png`, fullPage: !c.janela });
  const chP = await chLivres(p); // no estado da screenshot (OSD/aviso visíveis)
  const ctxA = await b.newContext({ viewport: c.vp, colorScheme: c.scheme, isMobile: !!c.mobile, bypassCSP: true, locale: 'pt-BR' });
  const pa = await ctxA.newPage(); await rotear(pa, c); await pa.goto(c.url, { waitUntil: 'networkidle' }).catch(() => {}); await pa.waitForTimeout(2500);
  if (c.aguardar) await pa.waitForSelector(c.aguardar, { timeout: 30000 }).catch(() => {});
  if (c.passos) await c.passos(pa);
  const sob = await sobreposicoes(pa);
  sob.push(...chP, ...await chLivres(pa));
  if (c.conferir) sob.push(...await c.conferir(pa)); // recurso:ch-faixa: CH± visíveis e clicáveis (também durante OSD/aviso)
  if (c.conferirApos) { await pa.waitForTimeout(c.conferirApos); sob.push(...await sobreposicoes(pa)); }
  await pa.addScriptTag({ content: axe });
  await esperarTransicoes(pa); // axe no estado final (scripts/axe-estavel.mjs)
  const r = await pa.evaluate(async () => { const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }); return r.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.length} — ${v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(', ')}`); }).catch(e => ['axe erro: ' + e.message]);
  const csp = erros.filter(e => /Content Security Policy|CSP/i.test(e));
  console.log(`\n## ${c.nome}\naxe: ${r.length ? r.join('\n  ') : 'sem violações'}\nconsole errors: ${erros.length ? erros.join('\n  ') : 'nenhum'}\nCSP: ${csp.length}\nsobre o player do YouTube: ${sob.length ? sob.join(', ') : 'nada'}`);
  falhas += r.length + csp.length + sob.length;
  await ctx.close(); await ctxA.close();
}
await b.close();
process.exit(falhas ? 1 : 0);
