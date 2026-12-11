// SEO (roadmap v3): sitemap.xml e robots.txt gerados no publicar (scripts/gerar-sitemap.mjs), dados estruturados
// schema.org em JSON-LD e hreflang absolutos. Funções puras, testadas em tests/seo.test.mjs.
// JSON-LD vai em <script type="application/ld+json">: bloco de dados, o navegador não executa, então a CSP
// (script-src sem 'unsafe-inline') não se aplica a ele — conferido no Chromium sem violação (tests/ui-seo.mjs).
import fs from 'node:fs';
import path from 'node:path';

/** URL pública padrão. Vai escrita no HTML versionado (hreflang/JSON-LD precisam de URL absoluta);
 *  se a publicação usar outra base, trocarBase() reescreve no destino. */
export const BASE_PADRAO = 'https://sintoniza.38.49.216.109.sslip.io';
export const EMPRESA = { nome: 'CGRFARINA SERVIÇOS', cnpj: '56.307.067/0001-04' };
const limpar = (b) => String(b).replace(/\/+$/, '');

/** Grupos de versões por idioma (hreflang no sitemap). Termos, privacidade e criadores têm EN. */
const GRUPOS = [
  { 'pt-BR': '/', es: '/es/', en: '/en/' },
  { 'pt-BR': '/termos.html', es: '/terminos.html', en: '/terms.html' },
  { 'pt-BR': '/privacidade.html', es: '/privacidad.html', en: '/privacy.html' },
  { 'pt-BR': '/criadores.html', es: '/creadores.html', en: '/creators.html' },
];
const FIXAS = GRUPOS.flatMap((g) => Object.values(g));
/** Idiomas com páginas geradas em /<idioma>/c/ e /<idioma>/p/ (PT na raiz). */
const PREFIXOS = ['', 'es/', 'en/'];

const subpastas = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(); } catch { return []; } };

/** URLs do site publicado em `destino`: fixas que existem + toda /c/, /es/c/, /p/, /es/p/ com index.html. */
export function urlsDoSite(destino, base) {
  const b = limpar(base);
  const existe = (rel) => fs.existsSync(path.join(destino, rel === '/' ? 'index.html' : rel.endsWith('/') ? `${rel}index.html` : rel));
  const out = [];
  for (const rel of FIXAS) {
    if (!existe(rel)) continue;
    const g = GRUPOS.find((x) => Object.values(x).includes(rel));
    const presentes = Object.entries(g).filter(([, r]) => existe(r));
    const alt = presentes.length > 1 ? Object.fromEntries([...presentes.map(([l, r]) => [l, b + r]), ['x-default', b + g['pt-BR']]]) : null;
    out.push({ loc: b + rel, alternates: alt });
  }
  for (const pasta of PREFIXOS.flatMap((pre) => [`${pre}c`, `${pre}p`])) {
    for (const id of subpastas(path.join(destino, pasta))) {
      if (existe(`/${pasta}/${id}/`)) out.push({ loc: `${b}/${pasta}/${encodeURIComponent(id)}/`, alternates: null });
    }
  }
  return out;
}

const escXml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

export function sitemapXml(urls) {
  const linhas = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'];
  for (const u of urls) {
    linhas.push('  <url>', `    <loc>${escXml(u.loc)}</loc>`);
    for (const [l, href] of Object.entries(u.alternates ?? {})) linhas.push(`    <xhtml:link rel="alternate" hreflang="${l}" href="${escXml(href)}"/>`);
    linhas.push('  </url>');
  }
  linhas.push('</urlset>', '');
  return linhas.join('\n');
}

export const robotsTxt = (base) => `User-agent: *
Disallow: /data/
Disallow: /api/
Allow: /

Sitemap: ${limpar(base)}/sitemap.xml
`;

/** JSON seguro dentro de <script>: "<" vira \u003c (nenhum "</script>" possível). */
export const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj, null, 1).replace(/</g, '\\u003c')}</script>`;

export function ldHome(base) {
  const b = limpar(base);
  return [
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${b}/#site`, name: 'Sintoniza Play', url: `${b}/`, inLanguage: ['pt-BR', 'es', 'en'], publisher: { '@id': `${b}/#org` } },
    { '@context': 'https://schema.org', '@type': 'Organization', '@id': `${b}/#org`, name: 'Sintoniza Play', legalName: EMPRESA.nome, taxID: EMPRESA.cnpj, url: `${b}/`, logo: `${b}/img/icone-512.png` },
  ];
}

/** Canal: TelevisionChannel que oferece um BroadcastService (programação contínua montada de vídeos do YouTube). */
export function ldCanal({ canal, base, idioma = 'pt-BR', categoria = '' }) {
  const b = limpar(base);
  const id = encodeURIComponent(canal.id);
  const url = `${b}${['es', 'en'].includes(idioma) ? `/${idioma}` : ''}/c/${id}/`;
  return {
    '@context': 'https://schema.org', '@type': 'TelevisionChannel', '@id': `${url}#canal`,
    name: `Canal ${canal.numero} ${canal.nome}`, broadcastChannelId: String(canal.numero), url,
    image: `${b}/img/og/${id}.jpg`, genre: categoria || undefined,
    providesBroadcastService: {
      '@type': 'BroadcastService', name: `${canal.nome} — Sintoniza Play`, broadcastDisplayName: canal.nome, url,
      inLanguage: idioma, broadcaster: { '@type': 'Organization', name: 'Sintoniza Play', legalName: EMPRESA.nome, url: `${b}/` },
    },
  };
}

/** Outra URL pública: reescreve a base padrão (hreflang, JSON-LD, canonical) no HTML publicado. */
export const trocarBase = (html, base) => (limpar(base) === BASE_PADRAO ? html : html.split(BASE_PADRAO).join(limpar(base)));
