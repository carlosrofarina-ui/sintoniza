#!/usr/bin/env node
// Gera <destino>/sitemap.xml e <destino>/robots.txt no publicar (modo normal e 'site'; sem rede, sem YouTube API).
// Roda depois de gerar-compartilhar.mjs: lista /c/<id>/, /es/c/<id>/ e, se existirem, /p/<id>/ e /es/p/<id>/.
// Se a base pública não for a padrão, reescreve hreflang/JSON-LD das páginas da raiz (scripts/seo.mjs, trocarBase).
//   node scripts/gerar-sitemap.mjs --destino /var/www/sintoniza --base https://exemplo
import fs from 'node:fs';
import path from 'node:path';
import { urlsDoSite, sitemapXml, robotsTxt, trocarBase } from './seo.mjs';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const destino = arg('destino');
const base = (arg('base') ?? process.env.SINTONIZA_URL_PUBLICA ?? '').replace(/\/+$/, '');
if (!destino || !/^https?:\/\//.test(base)) {
  console.error('uso: gerar-sitemap.mjs --destino <pasta publicada> --base <https://url-publica>');
  process.exit(2);
}
const gravar = (arq, txt) => { fs.writeFileSync(`${arq}.tmp`, txt); fs.renameSync(`${arq}.tmp`, arq); };
for (const f of fs.readdirSync(destino).filter((n) => n.endsWith('.html'))) {
  const arq = path.join(destino, f), h = fs.readFileSync(arq, 'utf8'), novo = trocarBase(h, base);
  if (novo !== h) gravar(arq, novo);
}
const urls = urlsDoSite(destino, base);
gravar(path.join(destino, 'sitemap.xml'), sitemapXml(urls));
gravar(path.join(destino, 'robots.txt'), robotsTxt(base));
console.log(`sitemap: ${urls.length} URLs em ${path.join(destino, 'sitemap.xml')}`);
