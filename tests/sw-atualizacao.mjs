// E2E do service worker: publica versão A com deploy/publicar.sh numa pasta temporária, abre no Chromium,
// publica versão B por cima, recarrega e confere que a página recebe B sem limpar cache à mão.
// Também confere o aviso "Nova versão disponível" (screenshot) e erros de CSP.
// Uso: SHOTS=/caminho node tests/sw-atualizacao.mjs   (requer playwright)
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
const OUT = path.resolve(process.env.SHOTS ?? 'shots'); fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sintoniza-sw-'));
const repo = path.join(tmp, 'repo'), www = path.join(tmp, 'www');
const PORTA = 8000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORTA}/`;
let falhas = 0;
const relatar = (nome, ok, msg = '') => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}${msg ? ': ' + msg : ''}`); if (!ok) falhas++; };

execFileSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', RAIZ + '/', repo + '/']);
function publicar(rotulo) {
  const env = { ...process.env, SINTONIZA_REPO: repo, SINTONIZA_DESTINO: www, SINTONIZA_ESTADO: path.join(tmp, 'estado'),
    SINTONIZA_ENV: path.join(tmp, 'nada.env'), SINTONIZA_DONO: `${process.getuid()}:${process.getgid()}`, YOUTUBE_API_KEY: '' };
  try { execFileSync('bash', [path.join(repo, 'deploy/publicar.sh'), 'monitor'], { env, stdio: 'pipe' }); } catch { /* monitor sem rede/chave sai ≠ 0, mas publica */ }
  const v = fs.readFileSync(path.join(www, 'sw.js'), 'utf8').match(/const VERSAO = "([^"]+)"/)?.[1];
  console.log(`publicado ${rotulo}: ${v}`);
  return v;
}

const vA = publicar('A');
const srv = spawn('python3', ['-m', 'http.server', String(PORTA), '--bind', '127.0.0.1', '-d', www], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const b = await chromium.launch();
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', locale: 'pt-BR' });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await p.goto(BASE + '?canal=lofi');
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  const versaoSW = () => p.evaluate(() => new Promise((res) => {
    navigator.serviceWorker.addEventListener('message', (e) => res(e.data.versao), { once: true });
    navigator.serviceWorker.controller.postMessage('versao');
  }));
  relatar('A: SW controla a página com a versão A', (await versaoSW()) === vA, await versaoSW());
  await p.reload(); await p.waitForTimeout(500);
  relatar('A: recarregar continua sem aviso', !(await p.locator('.nova-versao').count()));

  // Versão B: HTML e JS mudam no "repositório" e são publicados por cima.
  fs.writeFileSync(path.join(repo, 'index.html'), fs.readFileSync(path.join(repo, 'index.html'), 'utf8').replace('<head>', '<head>\n<meta name="sintoniza-teste" content="B">'));
  fs.appendFileSync(path.join(repo, 'js/atualizacao.js'), '\nexport const MARCA_TESTE = "B";\n');
  const vB = publicar('B');
  relatar('B: publicação com código novo gera versão nova', vB && vB !== vA, `${vA} → ${vB}`);
  relatar('B: publicar de novo sem mudança mantém a versão', publicar('B de novo') === vB);

  // Aba aberta: o SW novo é encontrado (reg.update roda de hora em hora; aqui forçamos) e o aviso aparece.
  await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await p.locator('.nova-versao').waitFor({ timeout: 15000 });
  relatar('aviso aparece com texto pt-BR', /Nova versão disponível/.test(await p.locator('.nova-versao').innerText()));
  await p.screenshot({ path: path.join(OUT, 'nova-versao-desktop.png') });
  await p.locator('.nova-versao').screenshot({ path: path.join(OUT, 'nova-versao-detalhe.png') });
  await Promise.all([p.waitForNavigation(), p.getByRole('button', { name: 'Atualizar' }).click()]);
  await p.waitForTimeout(500);
  relatar('após Atualizar: HTML B', (await p.locator('meta[name="sintoniza-teste"]').getAttribute('content').catch(() => null)) === 'B');
  relatar('após Atualizar: SW B', (await versaoSW()) === vB);
  const js = await p.evaluate(() => fetch('js/atualizacao.js').then((r) => r.text()));
  relatar('após Atualizar: JS B servido', js.includes('MARCA_TESTE'));
  relatar('caches antigos apagados', JSON.stringify(await p.evaluate(() => caches.keys())) === JSON.stringify([vB]));
  relatar('sem violações de CSP', !erros.some((e) => /Content Security Policy/i.test(e)), erros.filter((e) => /Content Security/i.test(e)).join(' | '));

  // Visitante que só volta depois (sem aba aberta): simples recarregar já entrega B.
  const ctx2 = await b.newContext({ locale: 'es' });
  const q = await ctx2.newPage();
  fs.writeFileSync(path.join(repo, 'index.html'), fs.readFileSync(path.join(repo, 'index.html'), 'utf8').replace('content="B"', 'content="A2"'));
  await q.goto(BASE + '?lang=es'); await q.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  fs.writeFileSync(path.join(repo, 'index.html'), fs.readFileSync(path.join(repo, 'index.html'), 'utf8').replace('content="A2"', 'content="C"'));
  publicar('C');
  await q.reload(); await q.waitForTimeout(300);
  relatar('visitante antigo: um reload já traz o HTML novo (rede primeiro)', (await q.locator('meta[name="sintoniza-teste"]').getAttribute('content')) === 'C');
  await q.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  const aviso = q.locator('.nova-versao');
  await aviso.waitFor({ timeout: 15000 }).catch(() => {});
  relatar('aviso em espanhol', /Nueva versión disponible/.test(await aviso.innerText().catch(() => '')));
  await q.setViewportSize({ width: 390, height: 844 });
  await q.screenshot({ path: path.join(OUT, 'nova-versao-celular-es.png') });
} finally {
  await b.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
