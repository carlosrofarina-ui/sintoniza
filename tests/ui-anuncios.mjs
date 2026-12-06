// Playwright — anúncios vindos do painel (/api/anuncios). Rede externa sempre bloqueada (nada sai do CI).
// 1) Tudo desligado (padrão; o servidor estático responde 404 em /api/anuncios): 0 pedidos a redes de anúncio,
//    0 espaços visíveis, sem erro de CSP.
// 2) Ligado com IDs de teste (AdSense no player, Amazon no guia): espaços preenchidos em canal comum, fora do
//    bloco do player; nada em canal kids, no zapping para kids e no modo kids; aviso de consentimento LGPD.
// Uso: BASE=http://localhost:8080/ SHOTS=/caminho node tests/ui-anuncios.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const REDES = /googlesyndication|doubleclick|adtrafficquality|fundingchoices|googletagservices|amazon-adsystem/;
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, ok, msg = '') => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome} ${msg}`); if (!ok) falhas++; };

async function contexto(configAnuncios) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', serviceWorkers: 'block' });
  if (configAnuncios) await ctx.route('**/api/anuncios*', (r) => r.fulfill({ json: configAnuncios }));
  const externos = [], csp = [];
  await ctx.route(/^https:\/\/(?!localhost)/, (r) => { externos.push(r.request().url()); return r.abort(); });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  const visiveis = () => p.evaluate(() => [...document.querySelectorAll('.anuncio')].filter((a) => !a.hidden || a.childElementCount).length);
  return { ctx, p, externos, csp, visiveis };
}

// ---- 1) tudo desligado ----
{
  const { ctx, p, externos, csp, visiveis } = await contexto(null);
  await p.goto(BASE + '?canal=dev'); await p.waitForSelector('#canal-nome:not(:empty)'); await p.waitForTimeout(800);
  relatar('desligado: 0 espaços visíveis', (await visiveis()) === 0);
  const ads = externos.filter((u) => REDES.test(u));
  relatar('desligado: 0 pedidos a redes de anúncio', ads.length === 0, ads.join(' '));
  relatar('desligado: aviso de consentimento escondido', await p.locator('#consentimento-anuncios').isHidden());
  relatar('desligado: sem erro de CSP', csp.length === 0, csp.join(' | '));
  await ctx.close();
}

// ---- 2) ligado com IDs de teste ----
const LIGADO = {
  ligado: true, versao: 1,
  redes: { adsense: { ligada: true, client: 'ca-pub-0000000000000000', slots: { player: '1111111111', guia: '' }, cmp: false },
    amazon: { ligada: true, tag: 'sintoniza-20', onelink: false }, admob: { ligada: false }, outra: { ligada: false, src: '' } },
  espacos: { player: 'adsense', guia: 'amazon' },
};
{
  const { ctx, p, externos, visiveis } = await contexto(LIGADO);
  await p.goto(BASE + '?canal=cantigas'); await p.waitForSelector('#canal-nome:not(:empty)'); await p.waitForTimeout(600);
  relatar('canal kids (102) no modo normal: sem anúncio', (await visiveis()) === 0);
  relatar('canal kids: nenhum script de anúncio pedido', !externos.some((u) => REDES.test(u)), externos.join(' '));

  await p.goto(BASE + '?canal=dev'); await p.waitForSelector('#canal-nome:not(:empty)'); await p.waitForTimeout(600);
  relatar('canal comum: 2 espaços preenchidos', (await visiveis()) === 2);
  relatar('AdSense no espaço do player', (await p.locator('#anuncio-player ins.adsbygoogle[data-ad-slot="1111111111"]').count()) === 1);
  relatar('Amazon no espaço do guia (link de afiliado)', (await p.locator('#anuncio-guia a.anuncio-amazon[rel="sponsored noopener"]').getAttribute('href'))?.includes('tag=sintoniza-20'));
  relatar('script do AdSense pedido (e bloqueado no CI)', externos.some((u) => u.includes('pagead2.googlesyndication.com')));
  const fora = await p.evaluate(() => {
    const ad = document.getElementById('anuncio-player'); const mol = document.querySelector('.moldura').getBoundingClientRect();
    return !document.getElementById('player-area').contains(ad) && ad.getBoundingClientRect().top - mol.bottom >= 32;
  });
  relatar('anúncio fora do bloco do player e afastado ≥ 32px', fora);
  const aviso = p.locator('#consentimento-anuncios');
  relatar('aviso de consentimento visível (sem CMP, sem escolha)', await aviso.isVisible());
  relatar('sem escolha: anúncios não personalizados', (await p.evaluate(() => window.adsbygoogle?.requestNonPersonalizedAds)) === 1);
  const longe = await p.evaluate(() => {
    const a = document.getElementById('consentimento-anuncios').getBoundingClientRect(); const m = document.querySelector('.moldura').getBoundingClientRect();
    return a.top >= m.bottom;
  });
  relatar('aviso de consentimento abaixo do player (nunca sobre)', longe);
  await p.screenshot({ path: `${OUT}/anuncios-ligado-canal-comum.png`, fullPage: true });
  await aviso.getByRole('button', { name: 'Aceitar personalizados' }).click();
  relatar('aceite: personalizados e aviso some', (await p.evaluate(() => [window.adsbygoogle.requestNonPersonalizedAds, localStorage.getItem('sintoniza:consentimento-anuncios')])).join() === '0,sim' && await aviso.isHidden());

  const botaoKids = p.locator('#dial-lista [data-id="kids"]');
  if (await botaoKids.count()) { await botaoKids.click(); await p.waitForTimeout(400); relatar('zapping para canal kids: espaços somem', (await visiveis()) === 0); }
  else relatar('botão do canal kids no dial', false);

  await p.goto(BASE + '?modo=kids'); await p.waitForTimeout(800);
  relatar('modo kids: sem anúncio', (await visiveis()) === 0);

  await p.goto(BASE + 'saude.html'); await p.waitForTimeout(500);
  relatar('saude.html sem anúncio', (await p.locator('.anuncio, ins.adsbygoogle').count()) === 0);
  await ctx.close();
}
await b.close();
console.log(falhas ? `ui-anuncios: ${falhas} falha(s)` : 'ui-anuncios: ok');
process.exit(falhas ? 1 : 0);
