// Gera as imagens de prévia (Open Graph 1200x630) em img/og/<id>.jpg para cada canal da grade e
// img/og/home.jpg, a partir de SVG/HTML próprio com a marca (sem thumbnails de terceiros).
// Versionadas no git (o servidor não tem navegador). Rodar quando entrar canal novo ou mudar nome/marca:
//   node scripts/gerar-og.mjs            (o teste tests/compartilhar.test.mjs acusa imagem faltando)
import { chromium } from 'playwright';
import fs from 'node:fs';
import { escHtml } from './compartilhar-paginas.mjs';

const raiz = new URL('..', import.meta.url);
const ler = (p) => fs.readFileSync(new URL(p, raiz));
// Uma grade por idioma (item 37): PT, ES e EN. Os ids das grades ES/EN terminam em -es/-en, então os arquivos não colidem.
const GRADES = [['data/grade.json', 'pt-BR'], ['data/grade-es.json', 'es'], ['data/grade-en.json', 'en']].filter(([g]) => fs.existsSync(new URL(g, raiz)));
const VIVO = { 'pt-BR': 'AO VIVO', es: 'EN VIVO', en: 'LIVE' };
const CANAL = { 'pt-BR': 'Canal', es: 'Canal', en: 'Channel' };
const fonte = (f) => `data:font/woff2;base64,${ler(`fonts/${f}`).toString('base64')}`; // setContent não carrega file://
const COR = { kids: '#FBBF24', tech: '#22D3EE', ciencia: '#A78BFA', musica: '#F472B6', culinaria: '#FB923C', ambiente: '#4ADE80', games: '#818CF8', esportes: '#A3E635', viagem: '#2DD4BF', bemestar: '#FDA4AF', natureza: '#7DD3FC', radicais: '#FDE047', aulas: '#F0ABFC' };
const icone = ler('img/logo-horizontal.svg').toString().match(/<svg x="0"[\s\S]*?<\/svg>/)[0]; // só o ícone da TV

const estilo = `
@font-face { font-family: "Chakra Petch"; src: url("${fonte('chakra-petch-latin-700-normal.woff2')}"); font-weight: 700; }
@font-face { font-family: "Manrope"; src: url("${fonte('manrope-latin-wght-normal.woff2')}"); font-weight: 200 800; }
* { box-sizing: border-box; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; font-family: Manrope, sans-serif; color: #E6F3FF; padding: 64px 72px;
  background: radial-gradient(700px 420px at 88% 18%, color-mix(in srgb, var(--cat) 26%, transparent), transparent 70%),
              radial-gradient(620px 380px at 6% 110%, rgb(34 211 238 / .16), transparent 70%), linear-gradient(160deg, #0E2350 0%, #050B1F 62%); }
.orbitas { position: absolute; right: -150px; top: 40px; width: 760px; height: 760px; opacity: .2; }
.topo { display: flex; align-items: center; gap: 22px; }
.topo svg { width: 88px; height: 88px; }
.marca { font: 700 44px/1 "Chakra Petch"; letter-spacing: 3px; }
.selo { display: inline-block; margin-left: 12px; padding: 6px 12px 4px; background: #22D3EE; color: #050B1F; border-radius: 8px; font-size: 26px; letter-spacing: 4px; vertical-align: middle; }
.vivo { position: absolute; top: 76px; right: 72px; display: flex; align-items: center; gap: 12px; padding: 12px 22px; border-radius: 999px;
  background: rgb(0 0 0 / .45); border: 2px solid rgb(255 92 122 / .7); font: 700 26px/1 "Chakra Petch"; letter-spacing: 3px; }
.vivo i { width: 16px; height: 16px; border-radius: 50%; background: #FF5C7A; box-shadow: 0 0 18px #FF5C7A; }
.canal { position: absolute; left: 72px; right: 72px; bottom: 64px; }
.rotulo { display: flex; align-items: center; gap: 16px; font: 700 30px/1 "Chakra Petch"; letter-spacing: 6px; color: #9DB2D3; text-transform: uppercase; }
.rotulo b { display: inline-block; width: 14px; height: 14px; border-radius: 4px; background: var(--cat); transform: rotate(45deg); }
.numero { font: 700 220px/.9 "Chakra Petch"; color: var(--cat); letter-spacing: -4px; margin-top: 18px; text-shadow: 0 0 60px color-mix(in srgb, var(--cat) 40%, transparent); }
.nome { font: 700 68px/1.05 "Chakra Petch"; margin-top: 14px; max-width: 1056px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.home .canal { bottom: 92px; }
.home h1 { font: 700 84px/1.04 "Chakra Petch"; margin: 0; max-width: 900px; }
.home p { font-size: 34px; color: #9DB2D3; margin: 22px 0 0; max-width: 820px; }
`;
const orbitas = `<svg class="orbitas" viewBox="0 0 512 512" fill="none" stroke="#5EEBFF" stroke-width="6"><ellipse cx="256" cy="262" rx="200" ry="76" transform="rotate(-28 256 262)"/><ellipse cx="256" cy="262" rx="200" ry="76" transform="rotate(28 256 262)"/></svg>`;
const topo = `<div class="topo">${icone.replace(/<svg x="0" y="0" width="300" height="300"/, '<svg')}<div class="marca">SINTONIZA<span class="selo">PLAY</span></div></div>`;
const pagina = (cat, corpo, cls = '', idioma = 'pt-BR') => `<!DOCTYPE html><html><head><style>${estilo}</style></head><body class="${cls}" style="--cat:${cat}">${orbitas}${topo}<div class="vivo"><i></i>${VIVO[idioma]}</div>${corpo}</body></html>`;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const saida = new URL('img/og/', raiz); fs.mkdirSync(saida, { recursive: true });
async function render(nome, html) {
  await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: new URL(`${nome}.jpg`, saida).pathname, type: 'jpeg', quality: 86 });
  console.log('ok', `img/og/${nome}.jpg`);
}
await render('home', pagina('#22D3EE', `<div class="canal"><h1>Canais do YouTube, ao vivo, como na TV.</h1><p>Tecnologia, ciência, música, games, esportes, viagem e infantil — é só sintonizar.</p></div>`, 'home'));
await render('home-es', pagina('#22D3EE', `<div class="canal"><h1>Canales de YouTube, en vivo, como en la tele.</h1><p>Tecnología, ciencia, música, deportes, viajes, cocina e infantil: solo tienes que sintonizar.</p></div>`, 'home', 'es'));
await render('home-en', pagina('#22D3EE', `<div class="canal"><h1>YouTube channels, live, like TV.</h1><p>Music, nature, science and kids: just tune in.</p></div>`, 'home', 'en'));
for (const [arq, idioma] of GRADES) {
  const grade = JSON.parse(ler(arq));
  const cats = JSON.parse(ler(`i18n/${idioma}.json`)).categorias ?? {};
  for (const c of grade.canais) {
    await render(c.id, pagina(COR[c.categoria] ?? '#22D3EE', `<div class="canal"><div class="rotulo"><b></b>${escHtml(cats[c.categoria] ?? c.categoria)} · ${CANAL[idioma]}</div><div class="numero">${c.numero}</div><div class="nome">${escHtml(c.nome)}</div></div>`, '', idioma));
  }
}
await b.close();
