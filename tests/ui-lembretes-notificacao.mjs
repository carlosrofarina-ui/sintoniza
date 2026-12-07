// recurso:lembretes — aviso "começou agora" no SITE: Notification do navegador no início do programa, permissão
// pedida só ao criar o 1º lembrete (nunca ao abrir), clique leva ao canal; negado/indisponível → aviso na página.
// Notification é simulada (determinística): registra pedidos de permissão e notificações criadas.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-lembretes-notificacao.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.BASE ?? 'http://127.0.0.1:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const b = await chromium.launch();
const canal = (p) => p.evaluate(() => new URL(location.href).searchParams.get('canal'));

async function abrir({ permissao, resposta = permissao, semApi = false, url = '?canal=lofi', semear = null, locale = 'pt-BR' }) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale, colorScheme: 'dark' });
  await ctx.route(/youtube|ytimg|googlesyndication/, (r) => r.abort());
  await ctx.addInitScript(({ permissao, resposta, semApi }) => {
    const reg = (window.__notif = { pedidos: 0, criadas: [] });
    if (semApi) { delete window.Notification; return; }
    class N { constructor(titulo, o) { this.titulo = titulo; this.o = o; reg.criadas.push(this); } close() {} }
    N.permission = permissao;
    N.requestPermission = async () => { reg.pedidos++; N.permission = resposta; return resposta; };
    window.Notification = N;
  }, { permissao, resposta, semApi });
  // função não serializa: vai como texto
  if (semear) await ctx.addInitScript(`(() => { if (!sessionStorage.__semeado2) { const f = ${semear}; localStorage.setItem('sintoniza:lembretes', JSON.stringify(f(Date.now()))); sessionStorage.__semeado2 = 1; } })()`);
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(BASE + url); await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20_000 }).catch((e) => { console.log('ERROS:', erros); throw e; });
  await p.waitForSelector('.rec-botoes [aria-haspopup=dialog]', { timeout: 20_000 }).catch(() => {});
  await p.waitForTimeout(800);
  return { ctx, p, erros };
}
async function lembrarFuturo(p, n = 0) {
  const achar = () => p.evaluate((n) => [...new Set([...document.querySelectorAll('.bloco.futuro:not(.live)')].map((e) => Number(e.dataset.col)))]
    .filter((c) => c > Date.now() + 10 * 60_000).sort((x, y) => x - y)[n], n);
  let col = await achar(); // perto da meia-noite a janela visível pode não ter bloco futuro: avança o guia
  for (let i = 0; i < 12 && col == null; i++) { await p.click('#guia-avancar'); await p.waitForTimeout(200); col = await achar(); }
  await p.locator(`.bloco.futuro[data-col="${col}"]`).first().click();
  await p.locator('.rec-lembrar').click();
  await p.waitForFunction(() => document.querySelector('.rec-lembrar')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 }).catch(() => {});
}
const comecaJa = (id = 'dev') => `(agora) => [{ id: '${id}@' + (agora + 2500), canalId: '${id}', canal: 'Dev & Código', titulo: 'Programa Teste', inicio: agora + 2500, avisado: true, comecou: false }]`;

// 1) abrir o site nunca pede permissão; o 1º lembrete pede; o 2º não
{
  const { ctx, p, erros } = await abrir({ permissao: 'default', resposta: 'granted' });
  relatar('abrir', 'não pede permissão ao abrir o site', (await p.evaluate(() => window.__notif.pedidos)) === 0);
  await lembrarFuturo(p, 0);
  relatar('1º lembrete', 'pede permissão uma vez', (await p.evaluate(() => window.__notif.pedidos)) === 1);
  await p.evaluate(() => { Notification.permission = 'default'; }); // mesmo se o usuário só fechou o pedido
  await lembrarFuturo(p, 1);
  relatar('2º lembrete', 'não pede de novo', (await p.evaluate(() => window.__notif.pedidos)) === 1);
  relatar('CSP/JS', erros.join(' | ') || 'sem erros', !erros.length);
  await ctx.close();
}
// 2) concedida: "começou agora" vira Notification; clique leva ao canal
for (const [locale, titulo, id] of [['pt-BR', 'Sintoniza: começou agora', 'dev'], ['es', 'Sintoniza: empezó ahora', 'codigo-es']]) {
  const { ctx, p, erros } = await abrir({ permissao: 'granted', semear: comecaJa(id), url: `?canal=lofi&lang=${locale}`, locale });
  await p.waitForFunction(() => window.__notif.criadas.length > 0, null, { timeout: 15_000 }).catch(() => {});
  const n = await p.evaluate(() => window.__notif.criadas.map((x) => ({ t: x.titulo, b: x.o.body, tag: x.o.tag })));
  relatar(`concedida ${locale}`, JSON.stringify(n), n.length === 1 && n[0].t === titulo && /Programa Teste/.test(n[0].b));
  await p.evaluate(() => window.__notif.criadas[0].onclick?.()); await p.waitForTimeout(600);
  relatar(`concedida ${locale}`, `clique leva ao canal: ${await canal(p)}`, (await canal(p)) === id);
  await p.waitForTimeout(3000);
  relatar(`concedida ${locale}`, 'não repete', (await p.evaluate(() => window.__notif.criadas.length)) === 1);
  relatar(`CSP/JS ${locale}`, erros.join(' | ') || 'sem erros', !erros.length);
  await ctx.close();
}
// 3) negada e 4) API indisponível: aviso na página, sem Notification
for (const [nome, op] of [['negada', { permissao: 'denied' }], ['indisponível', { semApi: true }]]) {
  const { ctx, p, erros } = await abrir({ ...op, semear: comecaJa() });
  const toast = await p.waitForSelector('.rec-toast', { timeout: 15_000 }).then((e) => e.textContent(), () => '');
  relatar(nome, `aviso na página: "${toast}"`, /Programa Teste está começando/.test(toast));
  relatar(nome, 'nenhuma Notification', (await p.evaluate(() => window.__notif.criadas.length)) === 0);
  const dentro = await p.evaluate(() => { const t = document.querySelector('.rec-toasts').getBoundingClientRect(), f = document.querySelector('.tela-video').getBoundingClientRect();
    return !(t.right > f.left && t.left < f.right && t.bottom > f.top && t.top < f.bottom); });
  relatar(nome, 'aviso não cobre o vídeo', dentro);
  await p.screenshot({ path: `${OUT}/lembrete-${nome}.png` });
  relatar(`CSP/JS ${nome}`, erros.join(' | ') || 'sem erros', !erros.length);
  await ctx.close();
}
// 5) app nativo: não duplica (o plugin agenda); modo kids: sem lembretes
{
  const { ctx, p } = await abrir({ permissao: 'granted', url: '?modo=kids' });
  relatar('kids', 'sem lembretes nem pedido de permissão', (await p.locator('.rec-botoes').count()) === 0 && (await p.evaluate(() => window.__notif.pedidos)) === 0);
  await ctx.close();
}

await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
