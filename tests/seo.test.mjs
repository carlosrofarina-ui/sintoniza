// SEO: sitemap.xml/robots.txt gerados no publicar, dados estruturados schema.org e hreflang absolutos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { urlsDoSite, sitemapXml, robotsTxt, ldHome, ldCanal, BASE_PADRAO, trocarBase } from '../scripts/seo.mjs';
import { paginaCanal, paginaHome } from '../scripts/compartilhar-paginas.mjs';

const RAIZ = new URL('..', import.meta.url).pathname;
const ler = (f) => readFileSync(join(RAIZ, f), 'utf8');
const B = 'https://s.io';
/** Validador local mínimo de JSON-LD schema.org: JSON válido, @context, @type conhecido, URLs absolutas. */
function validarLd(html) {
  const blocos = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.ok(blocos.length >= 1, 'tem JSON-LD');
  const tipos = [];
  const visitar = (o) => {
    if (Array.isArray(o)) return o.forEach(visitar);
    if (!o || typeof o !== 'object') return;
    if (o['@type']) tipos.push(o['@type']);
    for (const [k, v] of Object.entries(o)) {
      if (['url', 'logo', 'image', '@id', 'urlTemplate'].includes(k) && typeof v === 'string') assert.match(v, /^https:\/\//, `${k} absoluto`);
      visitar(v);
    }
  };
  for (const b of blocos) { assert.equal(b['@context'], 'https://schema.org'); visitar(b); }
  return tipos;
}

async function destinoFalso({ p = false } = {}) {
  const d = await mkdtemp(join(tmpdir(), 'seo-'));
  for (const f of ['index.html', 'termos.html', 'terminos.html', 'privacidade.html', 'privacidad.html', 'criadores.html', 'creadores.html', 'saude.html', 'terms.html', 'privacy.html', 'creators.html']) await writeFile(join(d, f), 'x');
  for (const c of ['c/kids', 'c/tech', 'es/c/futbol-es', 'es', 'en', 'en/c/lofi-en']) { await mkdir(join(d, c), { recursive: true }); await writeFile(join(d, c, 'index.html'), 'x'); }
  await mkdir(join(d, 'c/vazio'), { recursive: true }); // sem index.html: fica fora
  if (p) for (const c of ['p/abc123', 'es/p/xyz789', 'en/p/qwe456']) { await mkdir(join(d, c), { recursive: true }); await writeFile(join(d, c, 'index.html'), 'x'); }
  return d;
}

test('urlsDoSite: home, /es/, /en/, legais, /c/, /es/c/ e /en/c/; /p/ só se existir; nada de saúde nem pasta vazia', async () => {
  const u = urlsDoSite(await destinoFalso(), B).map((x) => x.loc);
  for (const esp of ['/', '/es/', '/termos.html', '/terminos.html', '/privacidade.html', '/privacidad.html', '/criadores.html', '/creadores.html', '/terms.html', '/privacy.html', '/creators.html', '/c/kids/', '/c/tech/', '/es/c/futbol-es/', '/en/', '/en/c/lofi-en/']) assert.ok(u.includes(B + esp), esp);
  assert.ok(!u.some((x) => /saude|vazio|\/p\//.test(x)));
  const comP = urlsDoSite(await destinoFalso({ p: true }), B).map((x) => x.loc);
  assert.ok(comP.includes(`${B}/p/abc123/`) && comP.includes(`${B}/es/p/xyz789/`) && comP.includes(`${B}/en/p/qwe456/`));
});

test('sitemapXml: XML válido do protocolo, com alternates pt-BR/es nos pares', async () => {
  const x = sitemapXml(urlsDoSite(await destinoFalso(), B));
  assert.match(x, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9" xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml">/);
  assert.equal((x.match(/<url>/g) ?? []).length, (x.match(/<\/url>/g) ?? []).length);
  assert.match(x, /<loc>https:\/\/s.io\/termos.html<\/loc>\n {4}<xhtml:link rel="alternate" hreflang="pt-BR" href="https:\/\/s.io\/termos.html"\/>\n {4}<xhtml:link rel="alternate" hreflang="es" href="https:\/\/s.io\/terminos.html"\/>\n {4}<xhtml:link rel="alternate" hreflang="en" href="https:\/\/s.io\/terms.html"\/>/);
  // home: pt-BR, es, en e x-default
  assert.match(x, /<loc>https:\/\/s.io\/<\/loc>\n {4}<xhtml:link rel="alternate" hreflang="pt-BR" href="https:\/\/s.io\/"\/>\n {4}<xhtml:link rel="alternate" hreflang="es" href="https:\/\/s.io\/es\/"\/>\n {4}<xhtml:link rel="alternate" hreflang="en" href="https:\/\/s.io\/en\/"\/>\n {4}<xhtml:link rel="alternate" hreflang="x-default" href="https:\/\/s.io\/"\/>/);
  assert.doesNotMatch(x, /&(?!amp;|lt;|gt;|quot;|apos;)/, 'sem & cru');
});

test('robotsTxt: sitemap absoluto, bloqueia /data/ e /api/', () => {
  const r = robotsTxt(B);
  assert.match(r, /^User-agent: \*$/m);
  assert.match(r, /^Disallow: \/data\/$/m);
  assert.match(r, /^Disallow: \/api\/$/m);
  assert.match(r, /^Sitemap: https:\/\/s.io\/sitemap.xml$/m);
});

test('CLI gerar-sitemap grava sitemap.xml e robots.txt no destino', async () => {
  const d = await destinoFalso();
  execFileSync(process.execPath, [join(RAIZ, 'scripts/gerar-sitemap.mjs'), '--destino', d, '--base', B]);
  assert.match(await readFile(join(d, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/s.io\/c\/kids\/<\/loc>/);
  assert.match(await readFile(join(d, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/s.io\/sitemap.xml/);
});

test('home: JSON-LD WebSite + Organization (CGRFARINA SERVIÇOS) e hreflang absolutos', () => {
  const h = ler('index.html');
  const tipos = validarLd(h);
  assert.ok(tipos.includes('WebSite') && tipos.includes('Organization'));
  assert.match(h, /"legalName": "CGRFARINA SERVIÇOS"/);
  assert.match(h, new RegExp(`<link rel="alternate" hreflang="pt-BR" href="${BASE_PADRAO}/">`));
  assert.match(h, new RegExp(`<link rel="alternate" hreflang="es" href="${BASE_PADRAO}/es/">`));
  assert.match(h, new RegExp(`<link rel="alternate" hreflang="en" href="${BASE_PADRAO}/en/">`));
  assert.equal((h.match(/hreflang=/g) ?? []).length, 4, 'sem hreflang duplicado');
  assert.match(h, new RegExp(`<link rel="alternate" hreflang="x-default" href="${BASE_PADRAO}/">`));
  assert.deepEqual(ldHome(BASE_PADRAO).map((o) => o['@type']), ['WebSite', 'Organization']);
});

test('legais/criadores: description e hreflang absolutos (os dois idiomas)', () => {
  for (const [pt, es] of [['termos.html', 'terminos.html'], ['privacidade.html', 'privacidad.html'], ['criadores.html', 'creadores.html']]) {
    for (const f of [pt, es]) {
      const h = ler(f);
      assert.match(h, /<meta name="description" content="[^"]{50,160}">/, `${f}: description`);
      assert.match(h, new RegExp(`hreflang="pt-BR" href="${BASE_PADRAO}/${pt}"`), `${f}: pt-BR`);
      assert.match(h, new RegExp(`hreflang="es" href="${BASE_PADRAO}/${es}"`), `${f}: es`);
      assert.doesNotMatch(h, /hreflang="[^"]+" href="(?!https:)/, `${f}: nada relativo`);
    }
  }
});

test('terms/privacy (EN): description, hreflang pt-BR/es/en nas três versões, cláusula e rascunho', () => {
  for (const [pt, es, en] of [['termos.html', 'terminos.html', 'terms.html'], ['privacidade.html', 'privacidad.html', 'privacy.html'], ['criadores.html', 'creadores.html', 'creators.html']]) {
    for (const f of [pt, es, en]) {
      const h = ler(f);
      for (const [l, arq] of [['pt-BR', pt], ['es', es], ['en', en]]) assert.match(h, new RegExp(`hreflang="${l}" href="${BASE_PADRAO}/${arq}"`), `${f}: ${l}`);
    }
    const h = ler(en);
    assert.match(h, /<html lang="en">/);
    assert.match(h, /<meta name="description" content="[^"]{50,160}">/);
    assert.match(h, /CGRFARINA SERVIÇOS<\/strong>, CNPJ 56\.307\.067\/0001-04/);
    assert.match(h, /<a data-contato href="#">/);
    assert.match(h, /class="legal-rascunho" role="note">Draft: to be reviewed by a lawyer/);
    assert.doesNotMatch(h, /<script(?! src=| type="module" src=)/, 'sem script inline');
  }
});

test('trocarBase: troca a base padrão só em hreflang/JSON-LD (outra URL pública)', () => {
  const h = trocarBase(ler('index.html'), 'https://outro.exemplo');
  assert.ok(!h.includes(BASE_PADRAO));
  assert.match(h, /hreflang="es" href="https:\/\/outro.exemplo\/es\/"/);
  assert.equal(trocarBase('abc', BASE_PADRAO), 'abc');
});

test('/c/<id>/: JSON-LD TelevisionChannel + BroadcastService; hreflang; sem script executável', () => {
  const canal = { id: 'kids', numero: 10, nome: 'Kids' };
  for (const idioma of ['pt-BR', 'es', 'en']) {
    const h = paginaCanal({ canal, base: B, categoria: 'Infantil', programa: 'X', hora: '10:00', idioma });
    const tipos = validarLd(h);
    assert.ok(tipos.includes('TelevisionChannel') && tipos.includes('BroadcastService'), tipos.join());
    assert.doesNotMatch(h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ''), /<script/);
    const self = idioma === 'pt-BR' ? `${B}/c/kids/` : `${B}/${idioma}/c/kids/`;
    assert.match(h, new RegExp(`<link rel="alternate" hreflang="${idioma}" href="${self}">`));
  }
  assert.deepEqual(ldCanal({ canal, base: B, idioma: 'es', categoria: 'Infantil' })['@type'], 'TelevisionChannel');
  assert.equal(ldCanal({ canal, base: B, idioma: 'en' }).url, `${B}/en/c/kids/`);
  assert.equal(ldCanal({ canal, base: B, idioma: 'en' }).providesBroadcastService.inLanguage, 'en');
});

test('/es/ e /en/: hreflang pt-BR/es/en/x-default absolutos', () => {
  for (const idioma of ['es', 'en']) {
    const h = paginaHome({ base: B, idioma });
    assert.match(h, /hreflang="pt-BR" href="https:\/\/s.io\/"/);
    assert.match(h, /hreflang="es" href="https:\/\/s.io\/es\/"/);
    assert.match(h, /hreflang="en" href="https:\/\/s.io\/en\/"/);
    assert.match(h, /hreflang="x-default" href="https:\/\/s.io\/"/);
  }
});

test('JSON-LD não quebra com "</script>" no nome (escapa <)', () => {
  const h = paginaCanal({ canal: { id: 'x', numero: 1, nome: '</script><b>' }, base: B, categoria: 'c', idioma: 'pt-BR' });
  validarLd(h);
  assert.doesNotMatch(h.match(/ld\+json">([\s\S]*?)<\/script>/)[1], /</);
});

test('link do consentimento com texto descritivo (Lighthouse link-text)', () => {
  assert.equal(JSON.parse(ler('i18n/es.json')).anuncio.consentSaiba, 'Más información sobre privacidad');
  assert.equal(JSON.parse(ler('i18n/pt-BR.json')).anuncio.consentSaiba, 'Saiba mais sobre privacidade');
  assert.equal(JSON.parse(ler('i18n/en.json')).anuncio.consentSaiba, 'Learn more about privacy');
});
