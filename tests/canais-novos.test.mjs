// Canais/categorias da PARTE 2: toda categoria tem rótulo, cor no design system e só infantis no modo kids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { filtrarCanaisKids } from '../js/kids.js';

const ler = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fontes = JSON.parse(ler('data/fontes.json'));
const grade = JSON.parse(ler('data/grade.json'));
const status = JSON.parse(ler('data/status.json'));
const pt = JSON.parse(ler('i18n/pt-BR.json'));
const es = JSON.parse(ler('i18n/es.json'));
const css = ler('css/app.css');

test('canais novos presentes com números e categorias pedidos', () => {
  const por = Object.fromEntries(fontes.canais.map((c) => [c.numero, c]));
  for (const [n, cat] of [[303, 'ciencia'], [304, 'ciencia'], [403, 'musica'], [700, 'games'], [800, 'esportes'], [900, 'viagem'], [950, 'bemestar'], [960, 'natureza'], [850, 'radicais'], [250, 'aulas']]) {
    assert.equal(por[n]?.categoria, cat, `canal ${n}`);
    assert.equal(por[n].kids, false);
  }
  assert.ok(por[102].fontes.some((f) => f.nome === 'LUCCAS TOON'));
  assert.ok(por[302].fontes.some((f) => f.nome === 'Minutos Psíquicos'));
  assert.equal(por[900].fontes.find((f) => f.nome === 'Luisito Comunica').idioma, 'es');
  // 960 Natureza & Relaxar: só a playlist de sons da natureza do criador, sem maratonas
  assert.deepEqual(por[960].fontes.map((f) => [f.channelId, f.playlistId]), [['UC4lp9Emg1ci8eo2eDkB-Tag', 'PLdhB2hC90YEtzqvf0Tg1yX9WqsRQpUzd4']]);
  const nat = grade.canais.find((c) => c.id === 'natureza');
  assert.ok(nat.episodios.every((e) => e.duracao <= 180 * 60), '960: nenhum vídeo > 3 h');
  assert.ok(!nat.episodios.some((e) => /asmr|whisper|sussurr|christmas|natal|fireplace|lareira/i.test(e.titulo)), '960: sem fala/ASMR/Natal');
  assert.equal(pt.categorias.natureza, 'Natureza & Relaxar');
  assert.equal(es.categorias.natureza, 'Naturaleza y relax');
  // 850 Esportes Radicais: só playlists de produção própria de Red Bull e GoPro, sem quedas em destaque
  assert.ok(por[850].fontes.every((f) => /^PL/.test(f.playlistId) && ['UCblfuW_4rakIf2h6aqANefA', 'UCqhnX4jA0A5paNd1v-zEysw'].includes(f.channelId)));
  const rad = grade.canais.find((c) => c.id === 'radicais');
  assert.ok(rad.episodios.every((e) => e.duracao <= 60 * 60), '850: ≤ 60 min');
  assert.ok(!rad.episodios.some((e) => /wipeout|crash|slam|accident|acidente|injur|hospital/i.test(e.titulo)), '850: sem quedas/acidentes');
  assert.equal(pt.categorias.radicais, 'Esportes Radicais');
  assert.equal(es.categorias.radicais, 'Deportes extremos');
  // 250 Aulas & Cursos: só playlists de aulas da Khan Academy Brasil e da UNIVESP (universidade pública)
  assert.ok(por[250].fontes.every((f) => /^PL/.test(f.playlistId) && ['UCXj2oSzwg6G0iBjKg33joMQ', 'UCBL2tfrwhEhX52Dze_aO3zA'].includes(f.channelId)));
  const aulas = grade.canais.find((c) => c.id === 'aulas');
  assert.ok(aulas.episodios.every((e) => e.duracao <= 60 * 60), '250: ≤ 60 min');
  assert.ok(!aulas.episodios.some((e) => /khanmigo|turma|matr[ií]cula|inscri|desconto|promo|elei[çc]|partido/i.test(e.titulo)), '250: sem tutorial de plataforma, venda ou política');
  assert.equal(pt.categorias.aulas, 'Aulas & Cursos');
  assert.equal(es.categorias.aulas, 'Clases y cursos');
  assert.equal(new Set(fontes.canais.map((c) => c.numero)).size, fontes.canais.length, 'números únicos');
});

test('toda categoria usada tem rótulo pt-BR, chave es e cor clara/escura no CSS', () => {
  const cats = new Set(fontes.canais.map((c) => c.categoria));
  for (const c of cats) {
    assert.ok(fontes.categorias.some((x) => x.id === c), `categoria ${c} declarada`);
    assert.ok(pt.categorias[c], `pt-BR categorias.${c}`);
    assert.ok(c in es.categorias, `es categorias.${c}`);
    assert.ok(css.includes(`[data-cat="${c}"] { --cat: var(--cat-${c}); }`), `regra data-cat ${c}`);
    assert.ok((css.match(new RegExp(`--cat-${c}: #`, 'g')) ?? []).length >= 3, `cor --cat-${c} escura + claras`);
  }
});

test('grade e status cobrem todos os canais com ≥ 24 h (ou live) e modo kids só vê infantis', () => {
  for (const c of fontes.canais) {
    const g = grade.canais.find((x) => x.id === c.id);
    assert.ok(g, `grade tem ${c.id}`);
    const h = g.episodios.reduce((s, e) => s + e.duracao, 0) / 3600;
    assert.ok(h >= 23.5 || g.live?.noAr, `${c.id}: ${h.toFixed(1)} h`);
    assert.ok(status.canais[c.id], `status tem ${c.id}`);
  }
  const kids = filtrarCanaisKids(grade.canais);
  assert.ok(kids.length >= 3 && kids.every((c) => c.kids === true && c.categoria === 'kids'));
  assert.ok(!kids.some((c) => ['games', 'esportes', 'viagem', 'bemestar', 'natureza', 'radicais', 'aulas'].includes(c.categoria)));
});

// Item 36: mais canais 24/7 curados (ver docs/curadoria-canais.md).
const NOVAS = {
  103: ['kids', ['UC7G8k15G_FOFQ0hlyj_R7_w', 'UCiciNcI9sVSqn3YsGmG3PQQ', 'UCbcL7DLAdd6beWdh2GAnqmA', 'UCb7mSDa6UVj6ZEbvpd8_iyg', 'UCxTmdyNdj-s9t79UjVdLT_g']],
  303: ['ciencia', ['UCsgPO6cNV0wBG-Og3bUZoFA']],
  305: ['ciencia', ['UCFupUY6CNLg5Z7U7u4oEb5w', 'UC2mmP8ysfyko40KSn90x6Og', 'UCt6iLNEJT6v9VHm9hQ04W6g']],
  404: ['musica', ['UCJhjE7wbdYAae1G25m0tHAA']],
  405: ['musica', ['UC_aEa8K-EOJ3D6gOs7HcyNg', 'UCQ6hCusHlsIDXqoTbbTHSUQ']],
  406: ['musica', ['UC0MFq331Z7_CoSFimP84Mbw']],
  501: ['culinaria', ['UC-ddSPJhtaBX8Nf6DK2RFIg', 'UCBuP6FLScLbgTEUWP0wmI3A', 'UC92stP3p40WmY-6-8X14zbQ']],
};
test('item 36: canais novos com fontes oficiais, kids só no 1xx, live 24/7 no 404', () => {
  const por = Object.fromEntries(fontes.canais.map((c) => [c.numero, c]));
  for (const [n, [cat, ids]] of Object.entries(NOVAS)) {
    assert.equal(por[n]?.categoria, cat, `canal ${n}`);
    for (const id of ids) assert.ok(por[n].fontes.some((f) => f.channelId === id), `${n} tem ${id}`);
    assert.equal(Boolean(por[n].kids), cat === 'kids', `kids só nos 1xx (${n})`);
  }
  assert.equal(por[404].live?.channelId, 'UCJhjE7wbdYAae1G25m0tHAA');
  const novasFontes = new Set(Object.values(NOVAS).flatMap(([, ids]) => ids));
  assert.ok(novasFontes.size >= 15, `${novasFontes.size} fontes novas`);
  const doc = ler('docs/curadoria-canais.md');
  for (const id of novasFontes) assert.ok(doc.includes(id), `curadoria documenta ${id}`);
});

test('item 36: canais novos estão na grade montada, sem buraco (≥ 6 h de programação ou live)', () => {
  for (const n of Object.keys(NOVAS)) {
    const c = grade.canais.find((x) => x.numero === Number(n));
    assert.ok(c, `canal ${n} na grade`);
    const seg = (c.episodios ?? []).reduce((s, e) => s + e.duracao, 0);
    assert.ok(seg >= 6 * 3600 || c.live?.videoId, `canal ${n}: ${Math.round(seg / 3600)} h`);
  }
  assert.deepEqual(filtrarCanaisKids(grade.canais).map((c) => c.numero).filter((n) => n >= 200), [], 'modo kids só vê 1xx');
});
