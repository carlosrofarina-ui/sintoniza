#!/usr/bin/env node
// Gera, no destino publicado, uma página estática por programa da grade atual: /p/<videoId>/ (PT) ou /es/p/<videoId>/ (ES).
// Remove as páginas de programas que saíram da grade (volume limitado à grade atual). Sem rede, sem API do YouTube.
//   node scripts/gerar-programas.mjs --grade data/grade.json --destino /var/www/sintoniza --base https://exemplo [--idioma es|en]
import fs from 'node:fs';
import path from 'node:path';
import { programasDaGrade, VIDEO_ID } from '../js/programa-logica.js';
import { paginaPrograma } from './programa-paginas.mjs';

const arg = (n, padrao) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : padrao; };
const raiz = new URL('..', import.meta.url).pathname;
const gradeArq = arg('grade', path.join(raiz, 'data/grade.json'));
const destino = arg('destino');
const base = (arg('base', process.env.SINTONIZA_URL_PUBLICA) ?? '').replace(/\/+$/, '');
const idioma = ['es', 'en'].includes(arg('idioma')) ? arg('idioma') : 'pt-BR';
if (!destino || !/^https?:\/\//.test(base)) {
  console.error('uso: gerar-programas.mjs --destino <pasta publicada> --base <https://url-publica> [--grade data/grade.json] [--idioma es|en]');
  process.exit(2);
}
const grade = JSON.parse(fs.readFileSync(gradeArq, 'utf8'));
const pasta = path.join(destino, idioma === 'pt-BR' ? 'p' : path.join(idioma, 'p'));
const gravar = (arq, txt) => { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(`${arq}.tmp`, txt); fs.renameSync(`${arq}.tmp`, arq); };

// Build de produção: CSS/JS com hash no nome (mapa em <destino>/build.json).
let mapa = {};
try { mapa = JSON.parse(fs.readFileSync(path.join(destino, 'build.json'), 'utf8')).arquivos ?? {}; } catch { /* sem build: nomes originais */ }
const nome = (f) => mapa[f] ?? f;
const css = [nome('css/app.css'), nome('css/programa.css')], js = nome('js/programa.js');

const canais = Object.fromEntries((grade.canais ?? []).map((c) => [c.id, { id: c.id, numero: c.numero, nome: c.nome }]));
const programas = programasDaGrade(grade);
for (const p of programas.values()) gravar(path.join(pasta, p.videoId, 'index.html'), paginaPrograma({ programa: p, canais, base, idioma, css, js }));
// Limpeza: só pastas com cara de videoId que não estão mais na grade.
let removidas = 0;
for (const d of fs.existsSync(pasta) ? fs.readdirSync(pasta) : []) {
  if (VIDEO_ID.test(d) && !programas.has(d)) { fs.rmSync(path.join(pasta, d), { recursive: true, force: true }); removidas++; }
}
console.log(`programas: ${programas.size} páginas em ${pasta} (${removidas} antigas removidas; base ${base})`);
