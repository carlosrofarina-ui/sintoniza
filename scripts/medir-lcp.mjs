#!/usr/bin/env node
// LCP no celular (Moto G Power-like: 412x823, CPU 4x mais lenta, rede "4G lenta" 150 ms / 1,6 Mbps),
// sem rede externa (YouTube bloqueado: mede só o que é nosso). Mediana de N cargas frias.
// Uso: node scripts/medir-lcp.mjs <url> [n=5]
import { chromium } from 'playwright';
const [url, n = '5'] = process.argv.slice(2);
const b = await chromium.launch();
const amostras = [];
for (let i = 0; i < Number(n); i++) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.6, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await p.addInitScript(() => {
    window.__lcp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  const { lcp, bytes, pedidos } = await p.evaluate(() => {
    const rs = performance.getEntriesByType('resource').filter((r) => r.name.startsWith(location.origin));
    const nav = performance.getEntriesByType('navigation')[0];
    return { lcp: window.__lcp, pedidos: rs.length + 1, bytes: rs.reduce((s, r) => s + r.transferSize, nav?.transferSize ?? 0) };
  });
  amostras.push({ lcp, bytes, pedidos });
  await ctx.close();
}
await b.close();
const med = (k) => amostras.map((a) => a[k]).sort((x, y) => x - y)[Math.floor(amostras.length / 2)];
console.log(JSON.stringify({ url, lcpMs: Math.round(med('lcp')), kb: Math.round(med('bytes') / 1024), pedidos: med('pedidos') }));
