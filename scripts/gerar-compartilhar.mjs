#!/usr/bin/env node
// Gera, no destino publicado, as páginas de compartilhamento /c/<id>/index.html (prévia Open Graph para o
// WhatsApp, que não roda JS) e deixa absolutas as metas og:/twitter: da home (o WhatsApp não resolve URL relativa).
// Roda no deploy, depois do rsync e antes do chown (Node puro, sem navegador; as imagens img/og/*.jpg são versionadas
// e geradas por scripts/gerar-og.mjs).
//   node scripts/gerar-compartilhar.mjs --grade data/grade.json --destino /var/www/sintoniza --base https://exemplo
//   [--agora 2026-12-05T21:00:00-03:00]  (testes: instante fixo para "o que passa")
//   [--idioma es|en]  grade ES (item 37) ou EN: páginas em /<idioma>/c/<id>/ e prévia da home em /<idioma>/index.html
import fs from 'node:fs';
import path from 'node:path';
import { pontoAtual } from '../js/agenda.js';
import { paginaCanal, paginaHome, metasHome, alternativasHome, IDIOMAS_PREFIXO } from './compartilhar-paginas.mjs';

const arg = (n, padrao) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : padrao; };
const raiz = new URL('..', import.meta.url).pathname;
const gradeArq = arg('grade', path.join(raiz, 'data/grade.json'));
const destino = arg('destino');
const base = (arg('base', process.env.SINTONIZA_URL_PUBLICA) ?? '').replace(/\/+$/, '');
const agora = arg('agora') ? Date.parse(arg('agora')) : Date.now();
const idioma = IDIOMAS_PREFIXO.includes(arg('idioma')) ? arg('idioma') : 'pt-BR';
const pastaC = idioma === 'pt-BR' ? 'c' : path.join(idioma, 'c');
if (!destino || !/^https?:\/\//.test(base)) {
  console.error('uso: gerar-compartilhar.mjs --destino <pasta publicada> --base <https://url-publica> [--grade data/grade.json]');
  process.exit(2);
}

const grade = JSON.parse(fs.readFileSync(gradeArq, 'utf8'));
const cats = JSON.parse(fs.readFileSync(path.join(raiz, `i18n/${idioma}.json`), 'utf8')).categorias ?? {};
// ES: hora de Bogotá (meio-termo entre CO/MX e AR); EN: Nova York; PT: Brasília.
const hora = new Intl.DateTimeFormat(idioma, { hour: '2-digit', minute: '2-digit', timeZone: { es: 'America/Bogota', en: 'America/New_York' }[idioma] ?? 'America/Sao_Paulo' });
const epocaMs = Date.parse(grade.epoca);

// Escrita atômica (tmp + rename): o Caddy nunca serve página pela metade.
const gravar = (arq, txt) => { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(`${arq}.tmp`, txt); fs.renameSync(`${arq}.tmp`, arq); };

// Build de produção (scripts/build.mjs): o CSS tem hash no nome; o mapa fica em <destino>/build.json.
let css = 'css/legal.css';
try { css = JSON.parse(fs.readFileSync(path.join(destino, 'build.json'), 'utf8')).arquivos['css/legal.css'] ?? css; } catch { /* sem build: nome original */ }

let n = 0;
for (const canal of grade.canais) {
  let programa = '', inicio = agora, live = false;
  try { const p = pontoAtual(canal, epocaMs, agora); programa = p?.episodio?.titulo ?? ''; inicio = p?.inicioMs ?? agora; live = !!p?.live; } catch { /* canal sem episódios válidos */ }
  gravar(path.join(destino, pastaC, canal.id, 'index.html'),
    paginaCanal({ canal, base, categoria: cats[canal.categoria] ?? canal.categoria, programa, hora: hora.format(inicio), live, idioma, css }));
  n++;
}

// Home ES/EN: prévia própria em /es/, /en/ (redireciona para /?lang=<idioma>). Home PT: metas e hreflang absolutos (idempotente).
if (idioma !== 'pt-BR') gravar(path.join(destino, idioma, 'index.html'), paginaHome({ base, idioma, css }));
const home = path.join(destino, 'index.html');
if (idioma === 'pt-BR' && fs.existsSync(home)) {
  let h = fs.readFileSync(home, 'utf8');
  for (const [k, v] of Object.entries(metasHome(base))) {
    h = h.replace(new RegExp(`(<meta (?:property|name)="${k}" content=")[^"]*(")`), `$1${v}$2`);
  }
  for (const [l, u] of alternativasHome(base)) {
    h = h.replace(new RegExp(`(<link rel="alternate" hreflang="${l}" href=")[^"]*(")`), `$1${u}$2`);
  }
  gravar(home, h);
}
console.log(`compartilhar: ${n} páginas em ${path.join(destino, pastaC)} (base ${base})`);
