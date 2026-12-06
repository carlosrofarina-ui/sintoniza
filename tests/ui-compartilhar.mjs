// recurso:compartilhar — Playwright: painel (sem Web Share) no celular 390px, Web Share e share nativo (stubs),
// mensagem PT/ES, wa.me, copiar link, Esc; axe 0, CSP 0, player-limpo; páginas /c/<id>/ geradas redirecionam.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-compartilhar.mjs   (servidor estático na raiz do repo)
import { chromium } from 'playwright';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { sobreposicoes } from '../scripts/player-limpo.mjs';
import { esperarTransicoes } from '../scripts/axe-estavel.mjs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
const URL_PUB = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url))).urlPublica.replace(/\/$/, '');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const CEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SEM_SHARE = () => { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); };

async function abrir(extra = {}, init = SEM_SHARE, url = '?canal=dev', bypassCSP = false) {
  const ctx = await b.newContext({ ...CEL, locale: 'pt-BR', colorScheme: 'dark', bypassCSP, permissions: ['clipboard-read', 'clipboard-write'], ...extra });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  if (init) await p.addInitScript(init);
  await p.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(1800);
  return { ctx, p, erros };
}
const csp = (erros) => erros.filter((e) => /Content Security Policy|CSP/i.test(e));

// ---------- painel (sem Web Share), celular 390 ----------
{
  const { ctx, p, erros } = await abrir();
  await p.click('#compartilhar'); await p.waitForTimeout(300);
  relatar('painel abre', 'aria-expanded=true', (await p.locator('#cmp-painel').isVisible()) && (await p.getAttribute('#compartilhar', 'aria-expanded')) === 'true');
  const msg = await p.textContent('#cmp-msg');
  // com programa no ar: forma longa com o título em *negrito*; sem sinal (ex.: CI sem YouTube): forma curta
  const prog = await p.evaluate(() => (document.querySelector('.sem-sinal-on') ? '' : document.getElementById('ep-titulo').textContent.replace(/\*/g, '').trim()));
  const esperada = prog && msg.includes('*')
    ? `📺 Tô assistindo *${prog}* no Canal 200 Dev & Código do Sintoniza Play, ao vivo agora. Vem ver: ${URL_PUB}/c/dev/`
    : `📺 Tô assistindo o Canal 200 Dev & Código do Sintoniza Play, ao vivo agora. Vem ver: ${URL_PUB}/c/dev/`;
  relatar('mensagem PT', msg, msg === esperada);
  const href = await p.getAttribute('.cmp-whats', 'href');
  relatar('WhatsApp (wa.me) com a mesma mensagem', href.slice(0, 40) + '…', href.startsWith('https://wa.me/?text=') && decodeURIComponent(href.split('text=')[1]) === msg);
  relatar('foco vai para o WhatsApp', await p.evaluate(() => document.activeElement.className), await p.evaluate(() => document.activeElement.classList.contains('cmp-whats')));
  await p.screenshot({ path: `${OUT}/compartilhar-celular-390.png`, fullPage: false });
  await p.locator('#cmp-painel').screenshot({ path: `${OUT}/compartilhar-painel-390.png` });
  await p.getByRole('button', { name: 'Copiar link' }).click(); await p.waitForTimeout(200);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  relatar('Copiar link', clip, clip === `${URL_PUB}/c/dev/`);
  await p.getByRole('button', { name: 'Copiar mensagem' }).click(); await p.waitForTimeout(200);
  relatar('Copiar mensagem', 'igual à prévia', (await p.evaluate(() => navigator.clipboard.readText())) === msg);
  const alvos = await p.evaluate(() => [...document.querySelectorAll('#cmp-painel .botao')].map((e) => Math.round(e.getBoundingClientRect().height)));
  relatar('toques ≥ 48px', alvos.join(','), alvos.every((h) => h >= 48));
  await p.locator('.cmp-whats').focus(); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  relatar('Esc fecha e devolve o foco', await p.evaluate(() => document.activeElement.id), !(await p.locator('#cmp-painel').isVisible()) && (await p.evaluate(() => document.activeElement.id)) === 'compartilhar');
  relatar('CSP (painel)', `${csp(erros).length}`, !csp(erros).length);
  await ctx.close();
}
// axe com o painel aberto (claro e escuro)
for (const scheme of ['dark', 'light']) {
  const { ctx, p } = await abrir({ colorScheme: scheme }, SEM_SHARE, '?canal=dev', true);
  await p.click('#compartilhar'); await p.waitForTimeout(300);
  const sob = await sobreposicoes(p);
  relatar(`player-limpo com painel aberto (${scheme})`, sob.join(', ') || 'nada sobre o iframe', !sob.length);
  await p.addScriptTag({ content: axeSrc });
  await esperarTransicoes(p); // axe no estado final (scripts/axe-estavel.mjs)
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], exclude: [['iframe']] }))
    .violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
  relatar(`axe painel ${scheme}`, v.join(' | ') || '0 violações', !v.length);
  await ctx.close();
}

// ---------- ES ----------
{
  // lang=es abre a grade ES (item 37): canal 200 é codigo-es e o link vai para /es/c/<id>/
  const { ctx, p } = await abrir({ locale: 'es' }, SEM_SHARE, '?canal=codigo-es&lang=es');
  await p.click('#compartilhar'); await p.waitForTimeout(300);
  const msg = await p.textContent('#cmp-msg');
  relatar('mensagem ES', msg, /^📺 Estoy viendo (\*[^*]+\* en el|el) Canal 200 Código y Tecnología de Sintoniza Play, en vivo ahora\. Ven a verlo: https:\/\/\S+\/es\/c\/codigo-es\/$/.test(msg));
  await ctx.close();
}

// ---------- Web Share API (stub): usa o compartilhar do sistema, sem painel ----------
{
  const { ctx, p, erros } = await abrir({}, () => { navigator.share = async (d) => { window.__compartilhado = d; }; });
  await p.click('#compartilhar'); await p.waitForTimeout(300);
  const d = await p.evaluate(() => window.__compartilhado);
  relatar('Web Share recebe a mensagem (link no texto, sem url duplicada)', JSON.stringify(d)?.slice(0, 90), !!d && d.text.endsWith(`${URL_PUB}/c/dev/`) && !d.url && !(await p.locator('#cmp-painel').isVisible()));
  relatar('CSP (web share)', `${csp(erros).length}`, !csp(erros).length);
  await ctx.close();
}
// cancelado pela pessoa: nada acontece; outro erro: cai no painel
{
  const { ctx, p } = await abrir({}, () => { navigator.share = async () => { throw new DOMException('x', 'NotAllowedError'); }; });
  await p.click('#compartilhar'); await p.waitForTimeout(300);
  relatar('Web Share com erro cai no painel', 'painel visível', await p.locator('#cmp-painel').isVisible());
  await ctx.close();
}

// ---------- app (Capacitor + @capacitor/share, stub) ----------
{
  const { ctx, p } = await abrir({}, () => {
    window.Capacitor = { isNativePlatform: () => true, Plugins: { Share: { share: async (o) => { window.__nativo = o; return {}; } } } };
  });
  await p.click('#compartilhar'); await p.waitForTimeout(300);
  const o = await p.evaluate(() => window.__nativo);
  relatar('app usa o share nativo', JSON.stringify(o)?.slice(0, 90), !!o && o.text.endsWith(`${URL_PUB}/c/dev/`) && !!o.dialogTitle);
  await ctx.close();
}

// ---------- páginas /c/<id>/ geradas: metas + redirecionamento sem JS e sem violação de CSP ----------
{
  const raiz = new URL('..', import.meta.url).pathname;
  // o gerador também absolutiza as metas da home no destino; aqui o destino é o próprio repo: guardar e restaurar index.html
  const indexOriginal = fs.readFileSync(`${raiz}index.html`);
  try { execFileSync('node', [`${raiz}scripts/gerar-compartilhar.mjs`, '--destino', `${raiz}`, '--base', URL_PUB, '--grade', `${raiz}data/grade.json`], { stdio: 'inherit' }); }
  finally { fs.writeFileSync(`${raiz}index.html`, indexOriginal); }
  const ctx = await b.newContext({ ...CEL, javaScriptEnabled: false }); // como o robô do WhatsApp: sem JS
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  const r = await p.request.get(BASE + 'c/dev/');
  const html = await r.text();
  const meta = (k) => html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`))?.[1];
  relatar('/c/dev/ metas OG', `${meta('og:title')} | ${meta('og:image')}`, r.ok() && meta('og:title') === 'Canal 200 Dev &amp; Código ao vivo | Sintoniza Play'
    && meta('og:image') === `${URL_PUB}/img/og/dev.jpg` && meta('twitter:card') === 'summary_large_image' && /^Tecnologia · /.test(meta('og:description')));
  const img = await p.request.get(BASE + 'img/og/dev.jpg');
  relatar('og:image servida (JPEG)', `${img.status()} ${img.headers()['content-type']}`, img.ok() && /jpeg/.test(img.headers()['content-type']));
  await p.goto(BASE + 'c/dev/'); await p.waitForURL(/\?canal=dev/, { timeout: 5000 }).catch(() => {});
  relatar('/c/dev/ redireciona sem JS', p.url(), /\/\?canal=dev$/.test(p.url()));
  relatar('CSP (página do canal)', `${csp(erros).length}`, !csp(erros).length);
  await ctx.close();
}

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
