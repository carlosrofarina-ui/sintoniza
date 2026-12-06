import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlYouTube, segundosNoVideo, linkAbrirNaTv, matrizQr } from '../js/na-tv.js';

test('URL do YouTube com o tempo do programa (segundos inteiros, sem negativo)', () => {
  assert.equal(urlYouTube('dQw4w9WgXcQ', 125.9), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=125s');
  assert.equal(urlYouTube('dQw4w9WgXcQ', 0), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(urlYouTube('dQw4w9WgXcQ', -3), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(urlYouTube('dQw4w9WgXcQ', null), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'live: sem t');
  assert.equal(urlYouTube('a_b-c1234XY', 61), 'https://www.youtube.com/watch?v=a_b-c1234XY&t=61s');
});

test('id inválido não gera link (nada de URL injetada)', () => {
  for (const id of ['', 'curto', 'x'.repeat(12), 'abc"><scrip', 'https://evil', null]) assert.equal(urlYouTube(id, 10), null, String(id));
});

test('segundos no vídeo: do player; sem player, pelo relógio da grade; live sem tempo', () => {
  assert.equal(segundosNoVideo({ tempoPlayer: 42.4, ponto: { startSeconds: 10, inicioMs: 0 } }, 99_000), 42.4);
  assert.equal(segundosNoVideo({ tempoPlayer: 0, ponto: { startSeconds: 10, inicioMs: 1_000 } }, 31_000), 40);
  assert.equal(segundosNoVideo({ tempoPlayer: 0, ponto: { inicioMs: 1_000, live: true } }, 31_000), null);
  assert.equal(segundosNoVideo({ tempoPlayer: 0, ponto: null }, 0), null);
});

test('link para abrir o Sintoniza na TV: site público, canal e ?tv=1 (e lang=es)', () => {
  assert.equal(linkAbrirNaTv('https://s.example/', 'dev', 'pt-BR'), 'https://s.example/?canal=dev&tv=1');
  assert.equal(linkAbrirNaTv('https://s.example', 'futbol-es', 'es'), 'https://s.example/?lang=es&canal=futbol-es&tv=1');
});

test('QR: matriz quadrada, com padrões de localização nos cantos', () => {
  const m = matrizQr('https://sintoniza.38.49.216.109.sslip.io/?canal=dev&tv=1');
  assert.ok(m.length >= 25 && m.every((l) => l.length === m.length));
  for (const [r, c] of [[0, 0], [0, m.length - 7], [m.length - 7, 0]]) {
    assert.ok(m[r][c] && m[r + 6][c + 6] && m[r + 3][c + 3] && !m[r + 1][c + 1], `finder em ${r},${c}`);
  }
});
