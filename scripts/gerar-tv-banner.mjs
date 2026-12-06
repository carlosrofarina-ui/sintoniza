// Gera app-assets/tv-banner.png (320x180, xhdpi) para o launcher da Android TV (leanback) a partir da
// marca em img/logo-horizontal.svg. Rodar de novo quando a marca mudar: node scripts/gerar-tv-banner.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const raiz = new URL('..', import.meta.url);
const logo = fs.readFileSync(new URL('img/logo-horizontal.svg', raiz), 'utf8');
const fonte = (f) => 'data:font/woff2;base64,' + fs.readFileSync(new URL(`fonts/${f}`, raiz)).toString('base64'); // setContent não carrega file://
const html = `<!DOCTYPE html><html><head><style>
@font-face { font-family: "Chakra Petch"; src: url("${fonte('chakra-petch-latin-700-normal.woff2')}"); font-weight: 700; }
html, body { margin: 0; width: 320px; height: 180px; overflow: hidden; }
body { display: grid; place-items: center; background: radial-gradient(220px 120px at 50% 58%, rgb(34 211 238 / .22), transparent 70%), linear-gradient(180deg, #0E2350, #050B1F); }
svg { width: 272px; height: auto; }
</style></head><body>${logo}</body></html>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 320, height: 180 }, deviceScaleFactor: 1 });
await p.setContent(html, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready);
const saida = new URL('app-assets/tv-banner.png', raiz);
fs.mkdirSync(new URL('app-assets/', raiz), { recursive: true });
await p.screenshot({ path: saida.pathname, omitBackground: false });
await b.close();
console.log('ok', saida.pathname);
