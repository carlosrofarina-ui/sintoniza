// Página por programa (/p/<videoId>/, /es/p/<videoId>/): gera as páginas numa cópia temporária do site (links
// simbólicos + scripts/gerar-programas.mjs), serve e confere conteúdo, próximo horário (cliente), botão para o canal,
// axe AA, CSP, nada de player; e o "Compartilhar programa" do detalhe do guia (fora do kids).
// Uso: SHOTS=/caminho node tests/ui-programa.mjs   (sobe o próprio servidor; BASE é ignorado)
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { esperarTransicoes } from '../scripts/axe-estavel.mjs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const RAIZ = new URL('..', import.meta.url).pathname;

// site temporário: tudo do repo por link simbólico, mais /p e /es/p gerados
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'sntz-prog-'));
for (const n of fs.readdirSync(RAIZ)) if (!['p', 'es', 'node_modules', '.git'].includes(n)) fs.symlinkSync(path.join(RAIZ, n), path.join(site, n));
const PORTA = 8600 + Math.floor(Math.random() * 300), BASE = `http://127.0.0.1:${PORTA}`;
const gerar = (...a) => execFileSync(process.execPath, [path.join(RAIZ, 'scripts/gerar-programas.mjs'), '--destino', site, '--base', BASE, ...a], { encoding: 'utf8' });
console.log(gerar('--grade', path.join(RAIZ, 'data/grade.json')).trim());
console.log(gerar('--grade', path.join(RAIZ, 'data/grade-es.json'), '--idioma', 'es').trim());
const srv = spawn('python3', ['-m', 'http.server', String(PORTA), '--bind', '127.0.0.1', '-d', site], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const grade = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/grade.json'), 'utf8'));
const vid = fs.readdirSync(path.join(site, 'p')).sort()[0];
const vidEs = fs.readdirSync(path.join(site, 'es/p')).sort()[0];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch();
async function abrir(url, { vp = { width: 1280, height: 800 }, cs = 'dark', bypassCSP = false, extra = {}, init } = {}) {
  const ctx = await b.newContext({ viewport: vp, colorScheme: cs, bypassCSP, ...extra });
  await ctx.route(/i\.ytimg\.com/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/youtube\.com|googlesyndication/, (r) => r.abort());
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + url);
  return { ctx, p, erros };
}

for (const [nome, url, vp, cs, extra] of [
  ['desktop-escuro', `/p/${vid}/`, { width: 1280, height: 800 }, 'dark', {}],
  ['desktop-claro', `/p/${vid}/`, { width: 1280, height: 800 }, 'light', {}],
  ['celular-escuro', `/p/${vid}/`, { width: 390, height: 844 }, 'dark', { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['es-claro', `/es/p/${vidEs}/`, { width: 1280, height: 800 }, 'light', {}],
]) {
  const es = nome.startsWith('es');
  const { ctx, p, erros } = await abrir(url, { vp, cs, extra });
  await p.waitForFunction(() => !/Abra o canal|Abre el canal/.test(document.getElementById('prog-quando-txt').textContent), null, { timeout: 8000 }).catch(() => {});
  const info = await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent, quando: document.getElementById('prog-quando-txt').textContent,
    href: document.getElementById('prog-assistir')?.getAttribute('href'), img: document.querySelector('.prog-capa img')?.alt, iframes: document.querySelectorAll('iframe').length,
    canonical: document.querySelector('link[rel=canonical]')?.href, og: document.querySelector('meta[property="og:image"]')?.content, lang: document.documentElement.lang,
    largura: document.documentElement.scrollWidth <= innerWidth }));
  const v = es ? vidEs : vid;
  relatar(nome, `título "${info.h1}"`, !!info.h1);
  relatar(nome, `próximo horário (cliente): "${info.quando}"`, es ? /(Al aire ahora|en el Canal \d+)/.test(info.quando) : /(Passando agora|no Canal \d+)/.test(info.quando));
  relatar(nome, `botão para o canal ${info.href}`, es ? /^\/\?lang=es&canal=/.test(info.href) : /^\/\?canal=/.test(info.href));
  relatar(nome, 'miniatura com alt, sem player', !!info.img && info.iframes === 0);
  relatar(nome, `canonical/og ${info.canonical}`, info.canonical === `${BASE}${es ? '/es' : ''}/p/${v}/` && info.og === `https://i.ytimg.com/vi/${v}/hqdefault.jpg` && info.lang === (es ? 'es' : 'pt-BR'));
  relatar(nome, 'sem rolagem horizontal', info.largura);
  const csp = erros.filter((e) => /Content Security Policy/.test(e));
  relatar(nome, `CSP ${csp.length} ${csp.join(' | ')}`, !csp.length);
  relatar(nome, 'sem erro de JS', !erros.some((e) => e.startsWith('pageerror')));
  await p.screenshot({ path: `${OUT}/programa-${nome}.png`, fullPage: true });
  if (nome === 'desktop-escuro') {
    await p.click('#prog-assistir'); await p.waitForURL(/canal=/);
    relatar(nome, `"Assistir no canal" abre o canal: ${new URL(p.url()).searchParams.get('canal')}`, !!new URL(p.url()).searchParams.get('canal'));
  }
  await ctx.close();
  const a = await abrir(url, { vp, cs, extra, bypassCSP: true });
  await a.p.waitForTimeout(800); await esperarTransicoes(a.p);
  await a.p.addScriptTag({ content: axeSrc });
  const viol = await a.p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target}`));
  relatar(nome, `axe AA ${viol.join(' | ') || '0 violações'}`, !viol.length);
  await a.ctx.close();
}

// limpeza: programa que saiu da grade é removido no próximo publicar
fs.mkdirSync(path.join(site, 'p', 'VELHOVELHO1')); fs.writeFileSync(path.join(site, 'p', 'VELHOVELHO1', 'index.html'), 'x');
gerar('--grade', path.join(RAIZ, 'data/grade.json'));
relatar('publicar', 'página antiga removida', !fs.existsSync(path.join(site, 'p', 'VELHOVELHO1')));

// guia: "Compartilhar programa" no detalhe de um bloco usa /p/<videoId>/
for (const [modo, url] of [['site', '/?canal=dev'], ['kids', '/?modo=kids']]) {
  const { ctx, p } = await abrir(url, { init: () => { delete Navigator.prototype.share; window.__copiado = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { window.__copiado = x; } } }); } });
  await p.waitForSelector('.bloco.futuro:not(.live)', { timeout: 20_000 });
  await p.locator('.bloco.futuro:not(.live)').first().click();
  await p.waitForSelector('#guia-detalhe .detalhe-titulo');
  const n = await p.locator('.detalhe-compartilhar').count();
  if (modo === 'kids') { relatar('guia kids', 'sem "Compartilhar programa"', n === 0); await ctx.close(); continue; }
  relatar('guia', 'botão "Compartilhar programa" no detalhe', n === 1);
  await p.click('.detalhe-compartilhar'); await p.waitForTimeout(300);
  const copiado = await p.evaluate(() => window.__copiado);
  const ids = new Set(grade.canais.flatMap((c) => (c.episodios ?? []).map((e) => e.videoId)));
  const m = /\/p\/([\w-]{11})\/$/.exec(copiado ?? '');
  relatar('guia', `link copiado ${copiado}`, !!m && ids.has(m[1]));
  relatar('guia', `aviso "${await p.textContent('#aviso')}"`, /copiado/.test(await p.textContent('#aviso')));
  await ctx.close();
}

await b.close(); srv.kill(); fs.rmSync(site, { recursive: true, force: true });
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
