// Painel admin: login real, axe (WCAG 2.1 AA) e capturas claro/escuro de cada seção.
// Uso: node tests/painel-ui.mjs   (sobe scripts/painel/demo.py com dados fictícios)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..');
const shots = process.env.SHOTS ?? join(raiz, 'shots');
mkdirSync(shots, { recursive: true });
const porta = 18788;
const srv = spawn('python3', ['-m', 'painel.demo', mkdtempSync(join(tmpdir(), 'painel-')), String(porta)], { cwd: join(raiz, 'scripts'), stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, DEMO_ANUNCIOS: 'ligado' } });
await new Promise((ok, erro) => { srv.stdout.on('data', (d) => String(d).includes('pronto') && ok()); srv.on('exit', () => erro(new Error('demo saiu'))); });
const base = `http://localhost:${porta}`;
const axe = readFileSync(join(raiz, 'node_modules/axe-core/axe.min.js'), 'utf8');
const navegador = await chromium.launch();
let falhas = 0;
try {
  const entrar = async (p) => {
    await p.goto(`${base}/login`);
    await p.fill('input[name=usuario]', 'demo');
    await p.fill('input[name=senha]', 'demo-sintoniza');
    await p.click('button[type=submit]');
    await p.waitForURL(`${base}/agora`);
  };
  for (const tema of ['dark', 'light']) {
    const nome = tema === 'dark' ? 'escuro' : 'claro';
    // CSP real do painel (capturas) + contexto à parte só para injetar o axe
    const ctx = await navegador.newContext({ colorScheme: tema, viewport: { width: 1280, height: 900 } });
    const ctxAxe = await navegador.newContext({ colorScheme: tema, viewport: { width: 1280, height: 900 }, bypassCSP: true });
    const p = await ctx.newPage(), pa = await ctxAxe.newPage();
    const csp = [];
    p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
    await entrar(p); await entrar(pa);
    await p.screenshot({ path: join(shots, `painel-login-${nome}.png`) }).catch(() => {});
    for (const slug of ['agora', 'canais', 'plataformas', 'top', 'erros', 'anuncios']) {
      await p.goto(`${base}/${slug}`);
      await p.screenshot({ path: join(shots, `painel-${slug}-${nome}.png`), fullPage: true });
      await pa.goto(`${base}/${slug}`);
      await pa.addScriptTag({ content: axe });
      const r = await pa.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.length}`));
      if (r.length) { falhas++; console.log(`[${nome}] /${slug} axe:`, r.join(', ')); }
    }
    // Anúncios: erro de validação (nada publicado) também passa no axe e é capturado
    for (const pg of [p, pa]) {
      await pg.goto(`${base}/anuncios`);
      await pg.fill('input[name=adsense_client]', 'pub-errado');
      await pg.getByRole('button', { name: 'Publicar alterações' }).click();
      await pg.waitForSelector('.aviso-erro');
    }
    await p.screenshot({ path: join(shots, `painel-anuncios-erro-${nome}.png`), fullPage: true });
    await pa.addScriptTag({ content: axe });
    const re = await pa.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.length}`));
    if (re.length) { falhas++; console.log(`[${nome}] /anuncios (erro) axe:`, re.join(', ')); }
    const celular = await navegador.newContext({ colorScheme: tema, viewport: { width: 390, height: 844 } });
    const pc = await celular.newPage(); await entrar(pc);
    await pc.screenshot({ path: join(shots, `painel-agora-celular-${nome}.png`), fullPage: true });
    await pc.goto(`${base}/anuncios`);
    await pc.screenshot({ path: join(shots, `painel-anuncios-celular-${nome}.png`), fullPage: true });
    if (csp.length) { falhas++; console.log(`[${nome}] CSP:`, csp); }
    await ctx.close(); await ctxAxe.close(); await celular.close();
  }
} finally { await navegador.close(); srv.kill(); }
console.log(falhas ? `painel-ui: ${falhas} problema(s)` : 'painel-ui: ok (axe AA sem violações, sem erro de CSP)');
process.exit(falhas ? 1 : 0);
