// recurso:app-tv — D-pad em ?tv=1 (foco EPG → player → CH±; Enter sintoniza), Voltar, axe, CSP, player-limpo,
// e screenshots TV 1920x1080 + celular 390 em pé/deitado. Requer playwright + axe-core e servidor estático.
// Uso: BASE=http://127.0.0.1:8080/ SHOTS=/caminho node tests/ui-app-tv.mjs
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
  await esperarTransicoes(p); // axe no estado final (scripts/axe-estavel.mjs)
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
  await esperarTransicoes(p); // axe no estado final (scripts/axe-estavel.mjs)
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
  const foraCinema = await p.evaluate(() => [...document.querySelectorAll('.moldura, .barra-ctrl, .rec-toasts')].filter((e) => e.checkVisibility()).map((e) => {
    const r = e.getBoundingClientRect(), mx = innerWidth * 0.05 - 1, my = innerHeight * 0.05 - 1;
    return (r.left < mx || r.top < my || r.right > innerWidth - mx || r.bottom > innerHeight - my) ? `${e.className} ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)}` : null;
  }).filter(Boolean));
  relatar('cinema na TV dentro do overscan 5%', foraCinema.join(' | ') || 'ok', !foraCinema.length);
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
// ================= TV tema claro + escuro: foco, contraste, overscan, alcance por D-pad =================
// Contraste WCAG entre duas cores CSS (rgb/rgba sobre branco/preto já resolvidas no navegador).
const RAMPA_FOCO = () => {
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
  // fundo efetivo: sobe pelos ancestrais compondo cores semitransparentes sobre o fundo da página
  const fundo = (e) => {
    const pilha = []; for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c.length) pilha.push(c); }
    let cor = rgb(getComputedStyle(document.documentElement).backgroundColor).slice(0, 3);
    for (const c of pilha.reverse()) { const a = c[3] ?? 1; cor = cor.map((v, i) => c[i] * a + v * (1 - a)); }
    return cor;
  };
  const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  return { rgb, fundo, contraste };
};

for (const tema of ['claro', 'escuro']) {
  const scheme = tema === 'claro' ? 'light' : 'dark';
  const ctx = await b.newContext({ viewport: TV, locale: 'pt-BR', colorScheme: scheme });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(BASE + '?tv=1&canal=lofi', { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(2000);
  relatar(`tv-${tema} tema aplicado`, scheme, await p.evaluate((s) => matchMedia(`(prefers-color-scheme: ${s})`).matches, scheme));

  // anel de foco ≥ 3px e ≥ 3:1 contra o fundo da página e contra o próprio elemento, em amostras de cada tipo
  const amostras = ['.moldura', '#ch-mais', '#fav', '#guia-agora', '.filtros .botao', '.grade .canal', '.grade .bloco.atual', '.grade .bloco:not(.atual)'];
  const aneis = [];
  for (const sel of amostras) {
    const r = await p.evaluate(([sel, fn]) => {
      const { rgb, fundo, contraste } = new Function(`return (${fn})()`)();
      const e = document.querySelector(sel); if (!e) return null;
      e.focus({ focusVisible: true });
      const s = getComputedStyle(e); const anel = rgb(s.outlineColor).slice(0, 3);
      const pagina = fundo(e.parentElement ?? document.body), proprio = fundo(e);
      return { sel, w: parseFloat(s.outlineWidth), estilo: s.outlineStyle, cPag: +contraste(anel, pagina).toFixed(2), cEl: +contraste(anel, proprio).toFixed(2) };
    }, [sel, RAMPA_FOCO.toString()]);
    if (r) aneis.push(r);
  }
  const ruins = aneis.filter((a) => a.estilo === 'none' || a.w < 3 || a.cPag < 3 || a.cEl < 3);
  relatar(`tv-${tema} anel de foco ≥3px e ≥3:1`, ruins.length ? JSON.stringify(ruins) : aneis.map((a) => `${a.sel} ${a.w}px ${a.cPag}/${a.cEl}`).join('; '), aneis.length >= 6 && !ruins.length);

  // overscan: tudo o que é visível e fixo/horizontal fica dentro de 5% das bordas
  const fora = await p.evaluate(() => {
    const W = innerWidth, H = innerHeight, mx = W * 0.05 - 1, my = H * 0.05 - 1, out = [];
    for (const e of document.querySelectorAll('body *')) {
      if (!e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) || e.closest('.sr, svg, .tela-video, .grade-rolagem, .dial-lista')) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const fixo = getComputedStyle(e).position === 'fixed';
      if (r.left < mx || r.right > W - mx || (fixo && (r.top < my || r.bottom > H - my))) out.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${[...e.classList].join('.')} ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)}`);
    }
    return out.slice(0, 6);
  });
  relatar(`tv-${tema} overscan 5%`, fora.length ? fora.join(' | ') : 'tudo dentro', !fora.length);

  // alcance por D-pad: BFS com setas a partir do player; todo focável visível é alcançável e nenhum é armadilha
  const grafo = await p.evaluate(async () => {
    const FOC = 'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]):not([type="hidden"]), summary, [tabindex]:not([tabindex="-1"])';
    const visiveis = () => [...document.querySelectorAll(FOC)].filter((e) => !e.closest('[inert], [hidden], .sr, .tela-video') && !e.classList.contains('pular')
      && (!e.closest('.grade') || e.tabIndex === 0) && e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0);
    const chave = (e) => (e.closest('.grade') ? 'grade' : e.id || `${e.tagName}.${[...e.classList].join('.')}#${[...document.querySelectorAll(e.tagName)].indexOf(e)}`);
    const todos = new Map(visiveis().map((e) => [chave(e), e]));
    const moldura = document.querySelector('.moldura');
    const vistos = new Set(), fila = [moldura], semSaida = [];
    while (fila.length) {
      const e = fila.shift(); const k = chave(e); if (vistos.has(k)) continue; vistos.add(k);
      let saidas = 0;
      for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        if (e === moldura && (key === 'ArrowUp' || key === 'ArrowDown')) continue; // ↑/↓ no player = CH±
        e.focus({ focusVisible: true });
        if (e.closest('.grade')) { // no guia, só as bordas importam aqui: leva à 1ª linha/coluna de canais
          if (key === 'ArrowDown' || key === 'ArrowRight') continue;
        }
        e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        const a = document.activeElement;
        if (e.closest('.grade') && a.closest('.grade')) { for (let i = 0; i < 40 && document.activeElement.closest('.grade'); i++) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }
        const d = document.activeElement;
        if (d && d !== e && d !== document.body) { saidas++; if (!vistos.has(chave(d))) fila.push(d); }
      }
      if (!saidas) semSaida.push(k);
    }
    const inalcancaveis = [...todos.keys()].filter((k) => !vistos.has(k));
    return { total: todos.size, vistos: vistos.size, inalcancaveis, semSaida };
  });
  relatar(`tv-${tema} D-pad alcança todos os focáveis`, `${grafo.vistos}/${grafo.total}${grafo.inalcancaveis.length ? ' faltam: ' + grafo.inalcancaveis.join(', ') : ''}`, !grafo.inalcancaveis.length);
  relatar(`tv-${tema} sem armadilha de foco`, grafo.semSaida.length ? grafo.semSaida.join(', ') : 'todos têm saída', !grafo.semSaida.length);

  // player → guia: o foco entra no canal atual
  await p.reload({ waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1800);
  await p.click('#ch-mais'); await p.waitForTimeout(600); // muda o canal atual (longe da 1ª linha)
  await p.click('#ch-mais'); await p.waitForTimeout(600);
  const atual = await p.textContent('#canal-nome');
  await p.focus('#guia-agora');
  for (let i = 0; i < 12 && !(await p.evaluate(() => !!document.activeElement.closest('.grade'))); i++) await p.keyboard.press('ArrowDown');
  const noGuia = await p.evaluate(() => { const c = document.activeElement.closest('[data-linha]'); return c && document.querySelector(`.canal[data-linha="${c.dataset.linha}"] .canal-nome, .canal[data-linha="${c.dataset.linha}"]`)?.textContent; });
  relatar(`tv-${tema} entrar no guia foca o canal atual`, `${atual} ⇢ ${noGuia}`, !!noGuia && noGuia.includes(atual));
  await p.screenshot({ path: `${OUT}/tv-${tema}-guia-foco.png` });

  // Back fecha painéis antes de sair: painel de foco aberto, foco no player → Esc fecha o painel, não sai
  await p.focus('.moldura'); await p.keyboard.press('Alt+Shift+F'); await p.waitForTimeout(400);
  const abriu = await p.locator('#rec-foco').isVisible();
  await p.focus('.moldura'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  relatar(`tv-${tema} Voltar fecha o painel de foco`, `abriu=${abriu} aberto=${await p.locator('#rec-foco').isVisible()}`, abriu && !(await p.locator('#rec-foco').isVisible()));
  await p.keyboard.press('Alt+Shift+F'); await p.waitForTimeout(300);
  await p.locator('#rec-foco button').first().focus(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  relatar(`tv-${tema} Esc dentro do painel fecha só o painel`, await ativo(p), !(await p.locator('#rec-foco').isVisible()));
  // detalhe de programa futuro no guia: Voltar limpa o detalhe e devolve o foco ao guia
  // caminho real do D-pad: canal atual no guia → → até um programa futuro → OK
  await p.focus('#guia-agora');
  for (let i = 0; i < 12 && !(await p.evaluate(() => !!document.activeElement.closest('.grade'))); i++) await p.keyboard.press('ArrowDown');
  for (let i = 0; i < 6 && !(await p.evaluate(() => document.activeElement.classList.contains('futuro'))); i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const temDetalhe = await p.evaluate(() => document.getElementById('guia-detalhe').childElementCount > 0);
  await p.locator('#guia-detalhe button').first().focus().catch(() => {});
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  relatar(`tv-${tema} Voltar fecha o detalhe do guia`, `antes=${temDetalhe} foco=${await ativo(p)}`, temDetalhe && (await p.evaluate(() => document.getElementById('guia-detalhe').childElementCount === 0 && !!document.activeElement.closest('.grade'))));

  await p.evaluate(() => scrollTo(0, 0)); await p.focus('.moldura'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/tv-${tema}-player.png` });
  await conferir(`tv-${tema}`, p, erros);
  await ctx.close();
  await axeEPlayer(`tv-${tema}`, TV, '?tv=1&canal=lofi', { colorScheme: scheme }, async (p) => {
    await p.focus('.grade [tabindex="0"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  });
}

// ---------- abertura em 1280x720: player inteiro na tela (página não rola sozinha) ----------
for (const [nome, vp] of [['tv-720', { width: 1280, height: 720 }], ['tv-1080', TV]]) {
  const ctx = await b.newContext({ viewport: vp, locale: 'pt-BR', colorScheme: 'dark' });
  const p = await ctx.newPage();
  await p.goto(BASE + '?tv=1&canal=lofi', { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(2000);
  const ver = () => p.evaluate(() => { const r = document.querySelector('.moldura').getBoundingClientRect(); return { y: Math.round(scrollY), topo: Math.round(r.top), base: Math.round(r.bottom), h: innerHeight }; });
  const a = await ver();
  relatar(`${nome} abre com o player inteiro`, JSON.stringify(a), a.y === 0 && a.topo >= 0 && a.base <= a.h);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(700); // CH+ no player também não rola a página
  const d = await ver();
  relatar(`${nome} CH+ não rola a página`, JSON.stringify(d), d.y === a.y);
  await p.screenshot({ path: `${OUT}/${nome}-abertura.png` });
  await ctx.close();
}
await b.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo ok');
process.exit(falhas ? 1 : 0);
