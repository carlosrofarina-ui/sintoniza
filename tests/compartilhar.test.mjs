import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { linkCanal, mensagemCompartilhar, urlWhatsApp, baseCompartilhar } from '../js/compartilhar-texto.js';
import { paginaCanal, metasHome, descricaoCanal, escHtml } from '../scripts/compartilhar-paginas.mjs';

const dic = { compartilhar: {
  mensagem: '📺 Tô assistindo *{programa}* no Canal {numero} {nome} do Sintoniza Play, ao vivo agora. Vem ver: {link}',
  mensagemSemPrograma: '📺 Tô assistindo o Canal {numero} {nome} do Sintoniza Play, ao vivo agora. Vem ver: {link}' } };
const t = (k, v = {}) => k.split('.').reduce((o, x) => o?.[x], dic).replace(/\{(\w+)\}/g, (_, x) => v[x]);
const canal = { id: 'dev', numero: 200, nome: 'Dev & Código', categoria: 'tech' };
const BASE = 'https://sintoniza.exemplo.com';

test('linkCanal: /c/<id>/ absoluto, sem barra dupla', () => {
  assert.equal(linkCanal(BASE, 'dev'), `${BASE}/c/dev/`);
  assert.equal(linkCanal(BASE + '/', 'dev'), `${BASE}/c/dev/`);
  assert.equal(linkCanal(BASE, 'a b'), `${BASE}/c/a%20b/`);
});

test('baseCompartilhar: URL pública da config; senão a origem http(s) real; nunca localhost do app', () => {
  assert.equal(baseCompartilhar({ urlPublica: 'https://x.com/' }, 'https://localhost'), 'https://x.com');
  assert.equal(baseCompartilhar({}, 'https://sintoniza.org'), 'https://sintoniza.org');
  assert.equal(baseCompartilhar({}, 'https://localhost'), null);
  assert.equal(baseCompartilhar({}, 'capacitor://localhost'), null);
});

test('mensagem: programa em negrito do WhatsApp, canal e link', () => {
  const m = mensagemCompartilhar(t, { canal, programa: 'Bora Tomar Café?', link: `${BASE}/c/dev/` });
  assert.equal(m, `📺 Tô assistindo *Bora Tomar Café?* no Canal 200 Dev & Código do Sintoniza Play, ao vivo agora. Vem ver: ${BASE}/c/dev/`);
});

test('mensagem: asteriscos do título não quebram o negrito; sem programa usa a variante curta', () => {
  assert.match(mensagemCompartilhar(t, { canal, programa: '*URGENTE* novo', link: 'L' }), /\*URGENTE novo\*/);
  assert.equal(mensagemCompartilhar(t, { canal, programa: '  ', link: 'L' }), '📺 Tô assistindo o Canal 200 Dev & Código do Sintoniza Play, ao vivo agora. Vem ver: L');
});

test('urlWhatsApp: wa.me com texto codificado', () => {
  assert.equal(urlWhatsApp('Oi & tchau 📺'), 'https://wa.me/?text=Oi%20%26%20tchau%20%F0%9F%93%BA');
});

test('escHtml escapa o necessário em atributo e texto', () => {
  assert.equal(escHtml(`a<b>&"c'`), 'a&lt;b&gt;&amp;&quot;c&#39;');
});

const html = paginaCanal({ canal, base: BASE, categoria: 'Tecnologia', programa: 'Bora <Tomar> Café?', hora: '21:33' });
const meta = (prop) => html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`))?.[1];

test('página do canal: Open Graph + Twitter Card completos e absolutos', () => {
  assert.equal(meta('og:title'), 'Canal 200 Dev &amp; Código ao vivo | Sintoniza Play');
  assert.equal(meta('og:url'), `${BASE}/c/dev/`);
  assert.equal(meta('og:image'), `${BASE}/img/og/dev.jpg`);
  assert.equal(meta('og:image:width'), '1200'); assert.equal(meta('og:image:height'), '630');
  assert.ok(meta('og:image:alt')); assert.equal(meta('og:type'), 'website'); assert.equal(meta('og:locale'), 'pt_BR');
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.equal(meta('twitter:image'), meta('og:image'));
  assert.match(meta('og:description'), /^Tecnologia · /);
  assert.match(meta('og:description'), /Bora &lt;Tomar&gt; Café\?/);
});

test('página do canal: redireciona já para /?canal=<id> sem JS (CSP sem inline) e tem link visível', () => {
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/\?canal=dev">/);
  assert.match(html, /<a href="\/\?canal=dev">/);
  // único <script> permitido: JSON-LD (bloco de dados, não executa; a CSP não se aplica)
  assert.doesNotMatch(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ''), /<script|\sstyle=|\son\w+=/i);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'/);
  assert.match(html, /<link rel="canonical" href="https:\/\/sintoniza\.exemplo\.com\/\?canal=dev">/);
  assert.match(html, /<html lang="pt-BR">/);
});

test('descricaoCanal: com programa e horário; sem programa, só a categoria', () => {
  assert.equal(descricaoCanal({ categoria: 'Música', programa: 'lofi radio', hora: '10:00', live: true }), 'Música · ao vivo 24h agora: lofi radio. Programação contínua de canais do YouTube, como na TV.');
  assert.equal(descricaoCanal({ categoria: 'Ciência', programa: 'X', hora: '10:00' }), 'Ciência · no ar às 10:00: X. Programação contínua de canais do YouTube, como na TV.');
  assert.equal(descricaoCanal({ categoria: 'Ciência' }), 'Ciência · Programação contínua de canais do YouTube, como na TV.');
});

test('metasHome: og:image/url absolutos da home', () => {
  const h = metasHome(BASE);
  assert.equal(h['og:image'], `${BASE}/img/og/home.jpg`); assert.equal(h['og:url'], `${BASE}/`);
});

test('toda a grade tem og:image versionada (JPEG 1200x630, < 300 KB) e a home também', () => {
  const g = JSON.parse(fs.readFileSync(new URL('../data/grade.json', import.meta.url)));
  for (const id of ['home', ...g.canais.map((c) => c.id)]) {
    const f = new URL(`../img/og/${id}.jpg`, import.meta.url);
    assert.ok(fs.existsSync(f), `falta img/og/${id}.jpg — rode: node scripts/gerar-og.mjs`);
    const b = fs.readFileSync(f);
    assert.ok(b.length < 300_000, `${id}: ${b.length} bytes (WhatsApp prefere < 300 KB)`);
    let i = 2; while (i < b.length && !(b[i] === 0xFF && b[i + 1] >= 0xC0 && b[i + 1] <= 0xC2)) i += 2 + b.readUInt16BE(i + 2); // SOFn do JPEG
    assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1200, 630], id);
  }
});

test('gerar-compartilhar (CLI): páginas por canal + metas absolutas da home no destino, idempotente', async () => {
  const { execFileSync } = await import('node:child_process');
  const os = await import('node:os'); const path = await import('node:path');
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'sint-'));
  fs.copyFileSync(new URL('../index.html', import.meta.url), path.join(dest, 'index.html'));
  const grade = new URL('../data/grade.json', import.meta.url).pathname;
  const cli = new URL('../scripts/gerar-compartilhar.mjs', import.meta.url).pathname;
  const rodar = () => execFileSync('node', [cli, '--grade', grade, '--destino', dest, '--base', BASE + '/', '--agora', '2026-12-05T21:00:00-03:00'], { encoding: 'utf8' });
  const saida = rodar(); rodar(); // idempotente
  const g = JSON.parse(fs.readFileSync(grade));
  assert.match(saida, new RegExp(`${g.canais.length} páginas`));
  for (const c of g.canais) {
    const h = fs.readFileSync(path.join(dest, 'c', c.id, 'index.html'), 'utf8');
    assert.match(h, new RegExp(`<meta property="og:title" content="Canal ${c.numero} `));
    assert.match(h, new RegExp(`og:image" content="${BASE}/img/og/${c.id}\\.jpg"`));
    assert.match(h, /og:description" content="[^"]+ · (no ar às \d\d:\d\d|ao vivo 24h agora): [^"]+"/, `${c.id} sem o que passa`);
  }
  const home = fs.readFileSync(path.join(dest, 'index.html'), 'utf8');
  for (const [k, v] of Object.entries(metasHome(BASE))) assert.match(home, new RegExp(`(property|name)="${k}" content="${v.replace(/[.?]/g, '\\$&')}"`), k);
  assert.equal((home.match(/property="og:image"/g) ?? []).length, 1);
  fs.rmSync(dest, { recursive: true });
});
