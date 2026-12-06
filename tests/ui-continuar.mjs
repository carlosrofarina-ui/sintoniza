// "Continue de onde parou" (site) e chave de aviso dos favoritos (app simulado: Capacitor mockado).
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-continuar.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const axeSrc = fs.readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const BASE = process.env.BASE ?? 'http://127.0.0.1:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
let falhas = 0;
const relatar = (nome, msg, ok) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${msg}`); if (!ok) falhas++; };
const b = await chromium.launch();
const canal = (p) => p.evaluate(() => new URL(location.href).searchParams.get('canal'));
const pronto = (p) => p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20_000 }).then(() => p.waitForTimeout(600));

// ---------- navegador ----------
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' });
  await ctx.route(/youtube|ytimg|googlesyndication/, (r) => r.abort());
  await ctx.addInitScript(() => { window.__avisos = []; document.addEventListener('DOMContentLoaded', () => {
    const a = document.getElementById('aviso'); new MutationObserver(() => window.__avisos.push(a.textContent)).observe(a, { childList: true, characterData: true, subtree: true }); }); });
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) erros.push(m.text()); });
  await p.goto(BASE + '?canal=dev'); await pronto(p);
  await p.goto(BASE); await pronto(p);
  const aviso = (await p.evaluate(() => window.__avisos)).find((x) => /Voltando/.test(x)) ?? '';
  relatar('navegador', `reabre no último canal: ${await canal(p)} — aviso "${aviso}"`, (await canal(p)) === 'dev' && /Voltando ao Canal 200/.test(aviso));
  await p.screenshot({ path: `${OUT}/continuar-navegador.png` });
  const gut = await p.evaluate(() => { const a = document.getElementById('aviso').getBoundingClientRect(), b = document.querySelector('.barra-ctrl').getBoundingClientRect(); return { a: a.left, b: b.left }; });
  relatar('navegador', `#aviso alinhado ao gutter da barra (${gut.a} = ${gut.b})`, gut.a === gut.b && gut.a > 0);
  await p.goto(BASE + '?canal=curiosos'); await pronto(p);
  relatar('navegador', `deep link vence: ${await canal(p)}`, (await canal(p)) === 'curiosos');
  await p.goto(BASE + '?tv=1'); await pronto(p);
  relatar('navegador', `?tv=1 também continua de onde parou: ${await canal(p)}`, (await canal(p)) === 'curiosos');
  await p.goto(BASE + '?canal=dev'); await pronto(p);
  await p.goto(BASE + '?modo=kids'); await pronto(p);
  relatar('navegador', `modo kids não reabre canal adulto: ${await canal(p)}`, (await canal(p)) !== 'dev');
  await p.goto(BASE); await pronto(p);
  relatar('navegador', 'chave de aviso dos favoritos não aparece', (await p.locator('#fav-aviso').count()) === 0);
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('bloqueado'); }; Storage.prototype.getItem = () => { throw new Error('bloqueado'); }; });
  relatar('navegador', `sem erros/CSP: ${erros.join(' | ') || 'nenhum'}`, !erros.length);
  await ctx.close();
}
{ // localStorage bloqueado não quebra a abertura
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/youtube|ytimg/, (r) => r.abort());
  await ctx.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('bloqueado'); }; Storage.prototype.setItem = () => { throw new Error('bloqueado'); }; });
  const p = await ctx.newPage(); const erros = []; p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(BASE); const ok = await p.waitForSelector('.dial-botao', { state: 'attached', timeout: 20_000 }).then(() => true, () => false);
  relatar('storage bloqueado', ok ? 'abre normalmente' : `não abriu: ${erros.join(' | ')}`, ok);
  await ctx.close();
}

// ---------- app simulado (Capacitor mockado) ----------
for (const tema of ['dark', 'light']) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', colorScheme: tema, deviceScaleFactor: 2, bypassCSP: true });
  await ctx.route(/youtube|ytimg|googlesyndication/, (r) => r.abort());
  await ctx.addInitScript(() => {
    const reg = (window.__ln = { chamadas: [], pend: [] });
    const LocalNotifications = {
      addListener() {}, requestPermissions: async () => { reg.chamadas.push('requestPermissions'); return { display: 'granted' }; },
      getPending: async () => ({ notifications: reg.pend }),
      cancel: async ({ notifications }) => { reg.chamadas.push('cancel'); reg.pend = reg.pend.filter((n) => !notifications.some((x) => x.id === n.id)); },
      schedule: async ({ notifications }) => { reg.chamadas.push('schedule'); reg.pend.push(...notifications); },
    };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications } };
    localStorage.setItem('sintoniza:favoritos', JSON.stringify(['dev']));
  });
  const p = await ctx.newPage();
  await p.goto(BASE); await pronto(p);
  const chave = p.locator('#fav-aviso');
  relatar(`app ${tema}`, 'chave aparece, desligada por padrão', (await chave.count()) === 1 && !(await chave.isChecked()));
  relatar(`app ${tema}`, 'sem pedido de permissão antes de ligar', !(await p.evaluate(() => __ln.chamadas.includes('requestPermissions'))));
  await chave.focus(); await p.keyboard.press('Space'); await p.waitForTimeout(500);
  const r = await p.evaluate(() => ({ ch: __ln.chamadas, pend: __ln.pend.map((n) => ({ id: n.id, tipo: n.extra.tipo, canal: n.extra.canalId, h: new Date(n.schedule.at).getHours() })) }));
  const fav = r.pend.filter((n) => n.tipo === 'favorito');
  relatar(`app ${tema}`, `ligar pede permissão e agenda ${fav.length} aviso(s) de dev (${r.ch.join(',')})`,
    r.ch[0] === 'requestPermissions' && fav.length > 0 && fav.length <= 20 && fav.every((n) => n.canal === 'dev' && n.h >= 8 && n.h < 22));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(300);
  const n2 = await p.evaluate(() => __ln.pend.filter((n) => n.extra.tipo === 'favorito').length);
  relatar(`app ${tema}`, `reagendar não duplica (${fav.length} → ${n2})`, n2 === fav.length);
  await p.locator('.fav-aviso').scrollIntoViewIfNeeded();
  await p.locator('.fav-aviso').screenshot({ path: `${OUT}/fav-aviso-${tema}.png` });
  await p.evaluate(() => document.getElementById('aviso').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}/fav-aviso-${tema}-tela.png` });
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run('.fav-aviso', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => x.id));
  relatar(`app ${tema}`, v.length ? 'axe: ' + v.join(', ') : 'axe 0 violações', !v.length);
  await chave.click(); await p.waitForTimeout(300);
  const n3 = await p.evaluate(() => __ln.pend.filter((n) => n.extra.tipo === 'favorito').length);
  relatar(`app ${tema}`, `desligar cancela tudo (${n3})`, n3 === 0);
  await ctx.close();
}
{ // modo kids no app: sem chave
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/youtube|ytimg/, (r) => r.abort());
  await ctx.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: { addListener() {}, getPending: async () => ({ notifications: [] }) } } }; });
  const p = await ctx.newPage(); await p.goto(BASE + '?modo=kids'); await pronto(p);
  relatar('app kids', 'sem chave de aviso no modo kids', (await p.locator('#fav-aviso').count()) === 0);
  await ctx.close();
}
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
