// Gera docs/marca/sintoniza-play-inpi.jpg: a marca mista (ícone + "SINTONIZA PLAY") num quadrado de 945×945 px
// (8×8 cm a 300 dpi), fundo da marca, JPG — para o pedido no e-Marcas (docs/inpi-dossie.md).
// Usa as fontes do site (Chakra Petch). Uso: BASE=http://127.0.0.1:8080/ node scripts/marca-inpi.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:8080/';
const svg = fs.readFileSync(new URL('../img/logo-horizontal.svg', import.meta.url), 'utf8');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 945, height: 945 }, deviceScaleFactor: 1 });
await p.goto(BASE + 'privacidade.html'); // mesma origem: carrega css/app.css e as fontes
await p.evaluate((s) => {
  document.head.querySelectorAll('script').forEach((x) => x.remove());
  document.body.className = ''; document.body.replaceChildren();
  document.documentElement.style.background = '#050B1F'; document.documentElement.style.backgroundImage = 'none';
  for (const s of document.styleSheets) { try { for (let i = s.cssRules.length - 1; i >= 0; i--) if (/::?(before|after)/.test(s.cssRules[i].selectorText ?? '')) s.deleteRule(i); } catch { /* */ } } // sem brilhos de fundo
  Object.assign(document.body.style, { margin: '0', background: '#050B1F', backgroundImage: 'none', width: '945px', height: '945px', display: 'grid', placeItems: 'center' });
  const d = document.createElement('div'); d.style.width = '865px'; d.innerHTML = s; d.firstElementChild.setAttribute('width', '865'); d.firstElementChild.removeAttribute('height');
  document.body.append(d);
}, svg);
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(300);
await p.screenshot({ path: new URL('../docs/marca/sintoniza-play-inpi.jpg', import.meta.url).pathname, type: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: 945, height: 945 } });
await b.close();
console.log('docs/marca/sintoniza-play-inpi.jpg');
