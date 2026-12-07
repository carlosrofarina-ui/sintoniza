// Item 37: grade em espanhol (América Latina). Seleção de idioma/grade, links e páginas de compartilhar em ES,
// e integridade de data/fontes-es.json + data/grade-es.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { escolherIdioma } from '../js/i18n.js';
import { gradeDoIdioma, statusDoIdioma, CHAVE_IDIOMA } from '../js/grade-idioma.js';
import { CONFIG_PADRAO } from '../js/config.js';
import { linkCanal } from '../js/compartilhar-texto.js';
import { paginaCanal, paginaHome } from '../scripts/compartilhar-paginas.mjs';
import { filtrarCanaisKids } from '../js/kids.js';

const ler = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('idioma: ?lang > salvo > navegador > pt-BR', () => {
  assert.equal(escolherIdioma('?lang=pt-BR', ['es-CO'], 'es'), 'pt-BR');
  assert.equal(escolherIdioma('', ['pt-BR'], 'es'), 'es');
  assert.equal(escolherIdioma('', ['es-AR', 'pt-BR'], null), 'es');
  assert.equal(escolherIdioma('', ['es-MX'], 'xx'), 'es', 'valor salvo inválido é ignorado');
  for (const l of ['es-CO', 'es-AR', 'es-MX', 'es-419', 'es']) assert.equal(escolherIdioma('', [l]), 'es', l);
  assert.equal(escolherIdioma('', ['en-US']), 'en', 'inglês tem grade própria (roadmap v3)');
  assert.equal(escolherIdioma('', ['fr-FR']), 'pt-BR');
  assert.equal(CHAVE_IDIOMA, 'sintoniza:idioma');
});

test('grade e status por idioma, com config.grade como padrão', () => {
  assert.equal(gradeDoIdioma(CONFIG_PADRAO, 'es'), 'data/grade-es.json');
  assert.equal(gradeDoIdioma(CONFIG_PADRAO, 'pt-BR'), 'data/grade.json');
  assert.equal(gradeDoIdioma({ grade: 'x/grade.json' }, 'es'), 'x/grade.json', 'config antiga sem grades');
  assert.equal(gradeDoIdioma({ grade: 'g.json', grades: { es: 'https://srv/data/grade-es.json' } }, 'es'), 'https://srv/data/grade-es.json');
  assert.equal(gradeDoIdioma({ grade: 'g.json', grades: { es: 'e.json' } }, 'fr'), 'g.json');
  assert.equal(statusDoIdioma('es'), 'data/status-es.json');
  assert.equal(statusDoIdioma('pt-BR'), 'data/status.json');
});

test('link de compartilhar: ES vai para /es/c/<id>/, PT continua /c/<id>/', () => {
  assert.equal(linkCanal('https://s.io/', 'kids'), 'https://s.io/c/kids/');
  assert.equal(linkCanal('https://s.io', 'futbol-es', 'es'), 'https://s.io/es/c/futbol-es/');
  assert.equal(linkCanal('https://s.io', 'kids', 'pt-BR'), 'https://s.io/c/kids/');
});

test('página de compartilhar ES: lang, og:locale es_419, textos e redirecionamento com lang=es', () => {
  const h = paginaCanal({ canal: { id: 'cocina-es', numero: 500, nome: 'Cocina Latina' }, base: 'https://s.io', categoria: 'Cocina',
    programa: 'Empanadas', hora: '20:00', idioma: 'es' });
  assert.match(h, /<html lang="es">/);
  assert.match(h, /og:locale" content="es_419"/);
  assert.match(h, /url=\/\?lang=es&amp;canal=cocina-es"|url=\/\?lang=es&canal=cocina-es"/);
  assert.match(h, /og:url" content="https:\/\/s\.io\/es\/c\/cocina-es\/"/);
  assert.match(h, /Canal 500 Cocina Latina en vivo \| Sintoniza Play/);
  assert.match(h, /al aire a las 20:00: Empanadas/);
  assert.match(h, /Ver ahora en Sintoniza Play/);
  assert.doesNotMatch(h, /Assistir|Programação|ao vivo/);
  const pt = paginaCanal({ canal: { id: 'kids', numero: 100, nome: 'Turminha' }, base: 'https://s.io', categoria: 'Infantil', programa: '', hora: '' });
  assert.match(pt, /<html lang="pt-BR">/); assert.match(pt, /url=\/\?canal=kids"/);
});

test('prévia da home em ES (/es/): metas em espanhol e redireciona para /?lang=es', () => {
  const h = paginaHome({ base: 'https://s.io/', idioma: 'es' });
  assert.match(h, /<html lang="es">/);
  assert.match(h, /og:locale" content="es_419"/);
  assert.match(h, /url=\/\?lang=es"/);
  assert.match(h, /og:url" content="https:\/\/s\.io\/es\/"/);
  assert.match(h, /TV en vivo/);
  assert.doesNotMatch(h, /<script/);
});

const fontes = ler('data/fontes-es.json'), grade = ler('data/grade-es.json'), gradePt = ler('data/grade.json');
const FAIXA = { kids: 1, tech: 2, ciencia: 3, musica: 4, culinaria: 5, viagem: 6, esportes: 7, ambiente: 8, games: 9, bemestar: 9 };

test('fontes-es: ≥ 15 fontes, ids -es únicos, faixas por categoria, kids só em 1xx', () => {
  const fs_ = fontes.canais.flatMap((c) => c.fontes.map((f) => f.channelId));
  assert.ok(new Set(fs_).size >= 15, `fontes distintas: ${new Set(fs_).size}`);
  const ids = fontes.canais.map((c) => c.id), nums = fontes.canais.map((c) => c.numero);
  assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(nums).size, nums.length);
  for (const c of fontes.canais) {
    assert.match(c.id, /-es$/, c.id);
    assert.equal(Math.floor(c.numero / 100), FAIXA[c.categoria], `${c.id} ${c.numero} ${c.categoria}`);
    assert.equal(c.kids === true, c.numero < 200, `${c.id}: kids só e sempre na faixa 1xx`);
  }
  const cats = new Set(fontes.canais.map((c) => c.categoria));
  for (const k of ['kids', 'tech', 'ciencia', 'culinaria', 'musica', 'viagem', 'esportes']) assert.ok(cats.has(k), k);
  const doc = fs.readFileSync(new URL('../docs/curadoria-canais-es.md', import.meta.url), 'utf8');
  for (const id of fs_) assert.ok(doc.includes(id), `doc sem ${id}`);
});

test('grade-es: todos os canais com ≥ 24 h ou live, sem colisão com a grade PT, kids ES só 1xx', () => {
  const ptIds = new Set(gradePt.canais.map((c) => c.id));
  assert.deepEqual(grade.canais.map((c) => c.id).sort(), fontes.canais.map((c) => c.id).sort());
  for (const c of grade.canais) {
    assert.ok(!ptIds.has(c.id), `id ${c.id} colide com a grade PT`);
    const h = c.episodios.reduce((s, e) => s + e.duracao, 0) / 3600;
    assert.ok(h >= 24 || c.live?.videoId, `${c.id}: ${h.toFixed(1)} h`);
  }
  const kids = filtrarCanaisKids(grade.canais);
  assert.ok(kids.length >= 2);
  assert.ok(kids.every((c) => c.numero >= 100 && c.numero <= 199 && c.kids === true));
  // canal 24h de criador da Colômbia/México (prioridade do dono): 403 Música Colombiana (Codiscos)
  const col = grade.canais.find((c) => c.id === 'colombiana-es');
  assert.deepEqual([col?.numero, col?.categoria, col?.kids], [403, 'musica', false]);
  assert.ok(!col.episodios.some((e) => ['KbfiLnjNAaA', 'YMFkhoc4lI0'].includes(e.videoId)), 'vídeos bloqueados na moderação');
  assert.ok(col.episodios.every((e) => e.duracao <= 3 * 3600), 'nenhuma maratona domina o canal');
  // canal 24h do México por playlists específicas de TV pública (fase 5): só cultura/documentários, nada de uploads
  const mx = grade.canais.find((c) => c.id === 'mexico-es');
  assert.deepEqual([mx?.numero, mx?.categoria, mx?.kids], [302, 'ciencia', false]);
  assert.ok(mx.fontes.length >= 5 && mx.fontes.every((f) => /^PL[\w-]+$/.test(f.playlistId)), 'toda fonte do 302 é playlist');
  const fontesMx = ler('data/fontes-es.json').canais.find((c) => c.id === 'mexico-es').fontes;
  assert.ok(fontesMx.every((f) => ['UCwFaHK7ir817prgY5Y-qemw', 'UCrnbT_nd9Dvg87PXefx7pQA'].includes(f.channelId)), 'Canal 22 ou TV UNAM');
  assert.ok(!mx.episodios.some((e) => /noticia|conferencia|mañanera|elecci|desfile/i.test(e.titulo)), 'sem noticiário/política');
  // faixa 7–12 coberta por canal feito para ela (não só pelo recuo para canais de menores)
  for (const idade of [7, 10, 12]) assert.ok(kids.some((c) => c.idades?.[0] <= idade && idade <= c.idades?.[1] && c.idades[0] >= 6), `ES sem canal para ${idade} anos`);
  const curiosos = grade.canais.find((c) => c.id === 'curiosos-es');
  assert.deepEqual([curiosos?.numero, curiosos?.kids, curiosos?.idades], [102, true, [7, 12]]);
  assert.ok(curiosos.episodios.every((e) => e.duracao <= 60 * 60), 'kids: ≤ 60 min');
  assert.ok(!curiosos.episodios.some((e) => e.videoId === 'T39nmKz5L88'), 'vídeo bloqueado na moderação');
});

test('i18n: es.json tem todas as chaves do pt-BR (nada cai no português)', () => {
  const chaves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? chaves(v, `${p}${k}.`) : [`${p}${k}`]));
  const val = (o, k) => k.split('.').reduce((x, p) => x?.[p], o);
  for (const arq of ['i18n/es.json', 'i18n/recursos/es.json']) {
    const pt = ler(arq.replace('es.json', 'pt-BR.json')), es = ler(arq);
    const vazio = (v) => v == null || v === '' || (Array.isArray(v) && v.some((x) => x === ''));
    const faltam = chaves(pt).filter((k) => !vazio(val(pt, k)) && vazio(val(es, k)));
    assert.deepEqual(faltam, [], `${arq}: textos vazios caem no português`);
  }
  assert.equal(ler('i18n/es.json')._status, undefined, 'es.json não é mais esqueleto');
});

test('cache da grade separado por idioma: offline, ES nunca recebe a grade PT salva', async () => {
  const { carregarGrade } = await import('../js/cache.js');
  const { chaveCacheGrade } = await import('../js/grade-idioma.js');
  const mem = new Map(); const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const ok = (dados) => async () => ({ ok: true, headers: { get: () => null }, json: async () => dados });
  await carregarGrade('data/grade.json', { fetch: ok({ g: 'pt' }), storage, chave: chaveCacheGrade('pt-BR') });
  await carregarGrade('data/grade-es.json', { fetch: ok({ g: 'es' }), storage, chave: chaveCacheGrade('es') });
  const offline = async () => { throw new Error('offline'); };
  assert.deepEqual(await carregarGrade('data/grade-es.json', { fetch: offline, storage, chave: chaveCacheGrade('es') }), { g: 'es' });
  assert.deepEqual(await carregarGrade('data/grade.json', { fetch: offline, storage, chave: chaveCacheGrade('pt-BR') }), { g: 'pt' });
  assert.equal(chaveCacheGrade('pt-BR'), 'sintoniza:grade', 'PT mantém a chave antiga (cache dos usuários atuais)');
});
