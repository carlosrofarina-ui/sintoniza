// Controle do spike: abre o site real num Chromium (Playwright) e registra os estados do
// player do YouTube, como nativo/diagnostico.js faz no app. Uso: node controle-youtube.mjs <url> <saida>
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const [url, out = 'controle'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage();
const log = [];
p.on('console', (m) => { if (m.text().includes('[controle]')) { log.push(m.text()); console.log(m.text()); } });
await p.addInitScript(() => addEventListener('message', (ev) => {
  if (!/youtube/.test(ev.origin)) return;
  try { const d = JSON.parse(ev.data); if (typeof d?.info?.playerState === 'number') console.log(`[controle] yt-estado ${d.info.playerState}`); if (d?.event === 'onError') console.log(`[controle] yt-erro ${d.info}`); } catch {}
}));
await p.goto(url);
let ok = false;
for (let i = 0; i < 90 && !ok; i++) { await p.waitForTimeout(1000); ok = log.some((l) => l.endsWith('yt-estado 1')); }
await p.screenshot({ path: `${out}/tela.png` });
await writeFile(`${out}/log.txt`, log.join('\n') + '\n');
await b.close();
console.log(ok ? 'PLAYING no Chromium' : 'sem PLAYING no Chromium');
process.exit(ok ? 0 : 1);
