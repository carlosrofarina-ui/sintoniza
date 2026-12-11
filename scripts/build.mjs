#!/usr/bin/env node
// Build de produção: gera dist/ a partir da raiz do repo (que continua servível direto, para desenvolvimento).
//  - JS: bundle ESM por página (app, movimento, saude, legal) com code splitting, minificado, nomes com hash;
//    tema-inicial.js (script clássico, roda antes do CSS) só minificado e com hash. Sem source maps.
//  - CSS: cada folha minificada, com hash no nome; e, por página, todas as folhas juntas (ordem do HTML) num só
//    css/folhas-<hash>.css — 1 requisição em vez de 13 (as url() relativas continuam valendo: mesma pasta css/).
//  - HTML: src/href reescritos para os nomes com hash. A CSP não muda (sem inline: tudo continua em arquivo).
//  - Marca: cabeçalho de licença em todo JS/CSS + identificador do build (canary) — ver scripts/detectar-copia.md.
//  - Copia o resto do site (img, fonts, i18n, data, manifest, config.json, sw.js-modelo) e grava dist/build.json
//    (mapa nome → nome com hash, usado por gerar-compartilhar.mjs e copiar-site.mjs).
// Uso: node scripts/build.mjs [--saida dist]
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const TITULAR = 'CGRFARINA SERVIÇOS, CNPJ 56.307.067/0001-04';
/** Identificador fixo do projeto (canary): aparece em todo arquivo de build e na grade publicada. */
export const MARCA = 'sntz-7f3a9c2e-cgrf';
import { readdirSync } from 'node:fs';
/** Páginas = todo .html da raiz (PT e ES: privacidad.html, terminos.html…). */
export const PAGINAS = readdirSync(new URL('..', import.meta.url)).filter((n) => n.endsWith('.html')).sort();
const ENTRADAS_MODULO = ['js/app.js', 'js/movimento.js', 'js/saude.js', 'js/legal.js', 'js/programa.js', 'js/pagina-404.js'];
const CLASSICOS = ['js/tema-inicial.js'];
/** O que é copiado sem transformar (o resto da raiz não é site). */
const COPIAR = ['img', 'fonts', 'i18n', 'data', 'manifest.webmanifest', 'config.json', 'sw.js', 'LICENSE'];
const DATA_FORA = new Set(['status.json']); // vem do servidor (ESTADO)

export const cabecalho = (id) => `/*! Sintoniza Play — © 2025-2026 ${TITULAR}. Todos os direitos reservados.
 * Cópia, redistribuição ou uso deste código sem autorização são proibidos. Licença: /LICENSE. ${MARCA} build ${id} */`;

/**
 * Id determinístico: commit da última mudança no que entra no build. Mesma fonte → mesmos bytes e mesmos nomes
 * (publicação só de grade não muda a casca nem o sw.js, igual a scripts/carimbar_sw.py).
 */
export function idDoBuild() {
  try {
    return execFileSync('git', ['-C', RAIZ, 'log', '-1', '--format=%h', '--', 'js', 'css', ...PAGINAS, 'scripts/build.mjs'], { encoding: 'utf8' }).trim() || 'semgit';
  } catch { return 'semgit'; }
}

export const hashCurto = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
export const comHash = (rel, h) => rel.replace(/(\.[a-z0-9]+)$/i, `-${h}$1`);

/** Troca src/href locais conforme o mapa (só caminhos relativos exatos, ex.: "js/app.js" ou "css/app.css"). */
export function reescreverHtml(html, mapa) {
  return html.replace(/\b(src|href)="([^":?#]+\.(?:m?js|css))"/g, (m, attr, url) => (mapa[url] ? `${attr}="${mapa[url]}"` : m));
}

const RE_FOLHA = /<link rel="stylesheet" href="(css\/[^":?#]+\.css)">/g;
/** Folhas locais de uma página, na ordem do HTML (só <link rel="stylesheet"> sem media: o build junta todas). */
export const folhasDaPagina = (html) => [...html.matchAll(RE_FOLHA)].map((m) => m[1]);

/** Troca as folhas da página por uma só (a primeira <link> vira o pacote; as outras saem, comentários ficam). */
export function juntarFolhas(html, destino) {
  let primeira = true;
  return html.replace(RE_FOLHA, () => (primeira ? ((primeira = false), `<link rel="stylesheet" href="${destino}">`) : ''));
}

async function listar(dir, ext) {
  const out = [];
  for (const e of await readdir(join(RAIZ, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...await listar(rel, ext));
    else if (e.name.endsWith(ext)) out.push(rel);
  }
  return out;
}

export async function construir({ saida = join(RAIZ, 'dist'), id } = {}) {
  id ??= process.env.SINTONIZA_BUILD_ID ?? idDoBuild();
  const banner = cabecalho(id);
  await rm(saida, { recursive: true, force: true });
  await mkdir(saida, { recursive: true });
  const mapa = {};

  // JS em módulo: bundle com splitting; nomes [name]-[hash]
  const r = await build({
    absWorkingDir: RAIZ, entryPoints: ENTRADAS_MODULO.map((e) => join(RAIZ, e)), outdir: join(saida, 'js'), bundle: true, splitting: true,
    format: 'esm', minify: true, target: ['es2022'], sourcemap: false, legalComments: 'none', charset: 'utf8',
    entryNames: '[name]-[hash]', chunkNames: 'c/[hash]', banner: { js: banner }, metafile: true, write: true,
    define: { __SINTONIZA_MARCA__: JSON.stringify(`${MARCA}:${id}`) }, logLevel: 'warning',
  });
  for (const [out, info] of Object.entries(r.metafile.outputs)) {
    if (info.entryPoint) mapa[relative(RAIZ, resolve(RAIZ, info.entryPoint)).replaceAll('\\', '/')] = relative(saida, resolve(RAIZ, out)).replaceAll('\\', '/');
  }
  for (const rel of CLASSICOS) {
    const { code } = await transform(await readFile(join(RAIZ, rel), 'utf8'), { minify: true, loader: 'js', target: 'es2017', legalComments: 'none' });
    const final = `${banner}\n${code}`;
    const alvo = comHash(rel, hashCurto(final));
    await mkdir(dirname(join(saida, alvo)), { recursive: true });
    await writeFile(join(saida, alvo), final);
    mapa[rel] = alvo;
  }
  for (const rel of await listar('css', '.css')) {
    const { code } = await transform(await readFile(join(RAIZ, rel), 'utf8'), { minify: true, loader: 'css', legalComments: 'none' });
    const final = `${banner}\n${code}`;
    const alvo = comHash(rel, hashCurto(final));
    await mkdir(dirname(join(saida, alvo)), { recursive: true });
    await writeFile(join(saida, alvo), final);
    mapa[rel] = alvo;
  }
  // Uma folha por página (item desempenho): as folhas na ordem do HTML viram um arquivo css/folhas-<hash>.css.
  // Fica em css/ para as url("../fonts/…") de css/app.css continuarem valendo; folha em subpasta com url()
  // relativa quebraria, então o build recusa.
  const pacotes = {};
  for (const p of PAGINAS) {
    const lista = folhasDaPagina(await readFile(join(RAIZ, p), 'utf8'));
    if (lista.length < 2) continue;
    const chave = lista.join('|');
    if (!pacotes[chave]) {
      let fonte = '';
      for (const rel of lista) {
        const css = await readFile(join(RAIZ, rel), 'utf8');
        if (dirname(rel) !== 'css' && /url\(\s*["']?(?!data:|https?:|\/)/.test(css)) throw new Error(`${rel}: url() relativa fora de css/ não pode entrar no pacote`);
        fonte += `/* ${rel} */\n${css}\n`;
      }
      const { code } = await transform(fonte, { minify: true, loader: 'css', legalComments: 'none' });
      const final = `${banner}\n${code}`;
      const alvo = `css/folhas-${hashCurto(final)}.css`;
      await writeFile(join(saida, alvo), final);
      pacotes[chave] = alvo;
    }
  }
  for (const p of PAGINAS) {
    const bruto = await readFile(join(RAIZ, p), 'utf8');
    const lista = folhasDaPagina(bruto);
    const html = reescreverHtml(lista.length > 1 ? juntarFolhas(bruto, pacotes[lista.join('|')]) : bruto, mapa)
      .replace(/<html([^>]*)>/, `<!-- Sintoniza Play © ${TITULAR}. Todos os direitos reservados. ${MARCA} -->\n<html$1>`);
    await writeFile(join(saida, p), html);
  }
  for (const c of COPIAR) {
    await cp(join(RAIZ, c), join(saida, c), { recursive: true, filter: (s) => !s.includes('__pycache__') && !DATA_FORA.has(s.split(/[\\/]/).pop()) });
  }
  await writeFile(join(saida, 'build.json'), JSON.stringify({ id, marca: MARCA, arquivos: mapa, folhas: pacotes }, null, 2) + '\n');
  return { id, mapa, folhas: pacotes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--saida');
  const { id, mapa } = await construir(i > 0 ? { saida: resolve(process.argv[i + 1]) } : {});
  console.log(`build ${id}: ${Object.keys(mapa).length} arquivos com hash em dist/`);
}
