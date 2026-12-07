#!/usr/bin/env node
// Copia o site de PRODUÇÃO (dist/, gerado por scripts/build.mjs: JS/CSS minificados e com hash) para app/www,
// o webDir do Capacitor — o mesmo build que o servidor publica.
// Fica de fora o que não é produto: docs, tests, scripts, deploy, data (grade/status vêm
// sempre do servidor — só data/grade.json entra, como reserva offline) e a própria pasta app. Depois ajusta a cópia (nunca o site):
//  - config.json: grade aponta para o servidor (SINTONIZA_SERVIDOR, padrão abaixo — o único lugar da URL)
//    e gradeReserva para a cópia embutida (usada sem rede e sem cache; js/cache.js);
//  - js/saude.js: status.json lido do servidor;
//  - CSP das páginas: connect-src/img-src ganham a origem do servidor;
//  - index.html: carrega nativo/diagnostico.js (log do estado do player no logcat).
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVIDOR_PADRAO = 'https://sintoniza.38.49.216.109.sslip.io';
export const FORA = new Set(['docs', 'tests', 'scripts', 'deploy', 'data', 'app', 'node_modules', 'shots', '.git', '.github',
  'README.md', 'package.json', 'package-lock.json', '_headers', '.gitignore']);

export function ajustarCsp(html, origem) {
  return html.replace(/(<meta http-equiv="Content-Security-Policy" content=")([^"]*)(")/, (_, a, csp, z) => {
    const mais = (dir) => (s) => s.replace(new RegExp(`(${dir} [^;]*)`), `$1 ${origem}`);
    return a + mais('img-src')(mais('connect-src')(csp)) + z;
  });
}

export function injetarDiagnostico(html) {
  if (html.includes('nativo/diagnostico.js')) return html;
  return html.replace(/<script type="module" src="js\/app(-[\w]+)?\.js"><\/script>/,
    (m) => `<script type="module" src="nativo/diagnostico.js"></script>\n${m}`);
}

/** status.json do servidor no bundle da página de saúde (aspas simples no fonte, duplas no minificado). */
export const ajustarSaude = (js, origem) => js.replace(/(["'])data\/(status(?:-es|-en)?\.json)\1/g, (_, q, arq) => `${q}${origem}/data/${arq}${q}`);

export function ajustarConfig(json, servidor) {
  const c = JSON.parse(json);
  return JSON.stringify({ ...c, grade: `${servidor}/data/grade.json`, gradeReserva: 'data/grade.json',
    // item 37: uma grade por idioma, do servidor, com a cópia embutida de cada uma como reserva offline
    grades: { 'pt-BR': `${servidor}/data/grade.json`, es: `${servidor}/data/grade-es.json`, en: `${servidor}/data/grade-en.json` },
    gradesReserva: { 'pt-BR': 'data/grade.json', es: 'data/grade-es.json', en: 'data/grade-en.json' },
    audiencia: `${servidor}/api/evento`, anuncios: `${servidor}/api/anuncios` }, null, 2) + '\n';
}

export async function copiarSite({ raiz, destino, servidor = SERVIDOR_PADRAO }) {
  const origem = new URL(servidor).origin;
  const repo = raiz;
  raiz = join(repo, 'dist');
  const { construir } = await import('../../scripts/build.mjs');
  const { mapa } = await construir({ saida: raiz });
  await rm(destino, { recursive: true, force: true });
  await mkdir(destino, { recursive: true });
  for (const nome of await readdir(raiz)) {
    if (FORA.has(nome) || nome.startsWith('.')) continue;
    await cp(join(raiz, nome), join(destino, nome), { recursive: true, filter: (s) => !s.includes('__pycache__') });
  }
  for (const nome of await readdir(destino)) {
    if (!nome.endsWith('.html')) continue;
    const p = join(destino, nome);
    let html = ajustarCsp(await readFile(p, 'utf8'), origem);
    if (nome === 'index.html') html = injetarDiagnostico(html);
    await writeFile(p, html);
  }
  await mkdir(join(destino, 'data'), { recursive: true });
  for (const g of ['grade.json', 'grade-es.json', 'grade-en.json']) await cp(join(repo, 'data', g), join(destino, 'data', g));
  const cfg = join(destino, 'config.json');
  await writeFile(cfg, ajustarConfig(await readFile(cfg, 'utf8'), origem));
  const saude = join(destino, mapa['js/saude.js']);
  await writeFile(saude, ajustarSaude(await readFile(saude, 'utf8'), origem));
  await cp(resolve(dirname(fileURLToPath(import.meta.url)), '../nativo'), join(destino, 'nativo'), { recursive: true });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  await copiarSite({ raiz: resolve(app, '..'), destino: join(app, 'www'), servidor: process.env.SINTONIZA_SERVIDOR || SERVIDOR_PADRAO });
  console.log('site copiado para', join(app, 'www'));
}
