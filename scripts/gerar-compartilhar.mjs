#!/usr/bin/env node
// Gera, no destino publicado, as páginas de compartilhamento /c/<id>/index.html (prévia Open Graph para o
// WhatsApp, que não roda JS) e deixa absolutas as metas og:/twitter: da home (o WhatsApp não resolve URL relativa).
// Roda no deploy, depois do rsync e antes do chown (Node puro, sem navegador; as imagens img/og/*.jpg são versionadas
// e geradas por scripts/gerar-og.mjs).
//   node scripts/gerar-compartilhar.mjs --grade data/grade.json --destino /var/www/sintoniza --base https://exemplo
//   [--agora 2026-12-05T21:00:00-03:00]  (testes: instante fixo para "o que passa")
import fs from 'node:fs';
import path from 'node:path';
import { pontoAtual } from '../js/agenda.js';
import { paginaCanal, metasHome } from './compartilhar-paginas.mjs';

const arg = (n, padrao) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : padrao; };
const raiz = new URL('..', import.meta.url).pathname;
const gradeArq = arg('grade', path.join(raiz, 'data/grade.json'));
const destino = arg('destino');
const base = (arg('base', process.env.SINTONIZA_URL_PUBLICA) ?? '').replace(/\/+$/, '');
const agora = arg('agora') ? Date.parse(arg('agora')) : Date.now();
if (!destino || !/^https?:\/\//.test(base)) {
  console.error('uso: gerar-compartilhar.mjs --destino <pasta publicada> --base <https://url-publica> [--grade data/grade.json]');
  process.exit(2);
}

const grade = JSON.parse(fs.readFileSync(gradeArq, 'utf8'));
const cats = JSON.parse(fs.readFileSync(path.join(raiz, 'i18n/pt-BR.json'), 'utf8')).categorias ?? {};
const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const epocaMs = Date.parse(grade.epoca);

// Escrita atômica (tmp + rename): o Caddy nunca serve página pela metade.
const gravar = (arq, txt) => { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(`${arq}.tmp`, txt); fs.renameSync(`${arq}.tmp`, arq); };

let n = 0;
for (const canal of grade.canais) {
  let programa = '', inicio = agora, live = false;
  try { const p = pontoAtual(canal, epocaMs, agora); programa = p?.episodio?.titulo ?? ''; inicio = p?.inicioMs ?? agora; live = !!p?.live; } catch { /* canal sem episódios válidos */ }
  gravar(path.join(destino, 'c', canal.id, 'index.html'),
    paginaCanal({ canal, base, categoria: cats[canal.categoria] ?? canal.categoria, programa, hora: hora.format(inicio), live }));
  n++;
}

// Home: troca o conteúdo das metas de URL por absolutos (idempotente).
const home = path.join(destino, 'index.html');
if (fs.existsSync(home)) {
  let h = fs.readFileSync(home, 'utf8');
  for (const [k, v] of Object.entries(metasHome(base))) {
    h = h.replace(new RegExp(`(<meta (?:property|name)="${k}" content=")[^"]*(")`), `$1${v}$2`);
  }
  gravar(home, h);
}
console.log(`compartilhar: ${n} páginas em ${path.join(destino, 'c')} (base ${base})`);
