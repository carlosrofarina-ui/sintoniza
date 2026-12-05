// Playwright: com anúncios LIGADOS (config interceptada), canal kids no modo normal não mostra espaço
// de anúncio; canal comum mostra, fora do bloco do player. AdSense/CMP e YouTube são bloqueados (sem rede).
// Uso: BASE=http://localhost:8080/ SHOTS=/caminho node tests/ui-anuncios.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const OUT = process.env.SHOTS ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let falhas = 0;
const relatar = (nome, ok, msg = '') => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome} ${msg}`); if (!ok) falhas++; };
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', serviceWorkers: 'block' });
await ctx.route('**/config.json*', (r) => r.fulfill({ json: { ads: { enabled: true, client: 'ca-pub-0000000000000000', slots: { player: '1', guia: '2' } }, consentimento: { cmp: true } } }));
const externos = [];
await ctx.route(/^https:\/\/(?!localhost)/, (r) => { externos.push(r.request().url()); return r.abort(); });
const p = await ctx.newPage();
const visiveis = () => p.evaluate(() => [...document.querySelectorAll('.anuncio')].filter((a) => !a.hidden || a.childElementCount).length);

await p.goto(BASE + '?canal=cantigas'); // canal 102 await p.waitForSelector('#canal-nome:not(:empty)'); await p.waitForTimeout(500);
relatar('canal kids no modo normal: sem anúncio', (await visiveis()) === 0);
relatar('canal kids: nenhum script de anúncio pedido', !externos.some((u) => /googlesyndication|fundingchoices/.test(u)), externos.join(' '));
await p.screenshot({ path: `${OUT}/anuncios-canal-kids.png`, fullPage: true });

await p.goto(BASE + '?canal=dev'); await p.waitForSelector('#canal-nome:not(:empty)'); await p.waitForTimeout(500);
relatar('canal comum: espaços aparecem', (await visiveis()) === 2);
const fora = await p.evaluate(() => {
  const ad = document.getElementById('anuncio-player'); const mol = document.querySelector('.moldura').getBoundingClientRect();
  return !document.getElementById('player-area').contains(ad) && ad.getBoundingClientRect().top - mol.bottom >= 32;
});
relatar('anúncio fora do bloco do player e afastado ≥ 32px', fora);
await p.screenshot({ path: `${OUT}/anuncios-canal-comum.png`, fullPage: true });

// troca para canal infantil sem recarregar: espaço some
const botaoKids = p.locator('#dial-lista [data-id="kids"]');
if (await botaoKids.count()) { await botaoKids.click(); await p.waitForTimeout(400); relatar('zapping para canal kids: espaço some', (await visiveis()) === 0); }
else relatar('botão do canal kids no dial', false);

await p.goto(BASE + 'saude.html'); await p.waitForTimeout(500);
relatar('saude.html sem anúncio', (await p.locator('.anuncio, ins.adsbygoogle').count()) === 0);
await b.close();
process.exit(falhas ? 1 : 0);
