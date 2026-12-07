// "Na TV" (item 40, opções b+c do docs/chromecast.md): links e QR, sem DOM. Testado em tests/na-tv.test.mjs.
import qrcode from './vendor/qrcode.js';

const ID = /^[A-Za-z0-9_-]{11}$/;

/** Vídeo atual no YouTube, no ponto em que está (o usuário transmite pelo botão do próprio YouTube). */
export function urlYouTube(videoId, segundos) {
  if (typeof videoId !== 'string' || !ID.test(videoId)) return null;
  const s = Math.floor(Number(segundos));
  return `https://www.youtube.com/watch?v=${videoId}${s > 0 ? `&t=${s}s` : ''}`;
}

/** Posição no vídeo: a do player; sem ela, pelo relógio da grade. Live: sem tempo (o YouTube abre no ao vivo). */
export function segundosNoVideo({ tempoPlayer, ponto }, agoraMs = Date.now()) {
  if (!ponto || ponto.live) return null;
  if (tempoPlayer > 0) return tempoPlayer;
  return (ponto.startSeconds ?? 0) + Math.max(0, (agoraMs - ponto.inicioMs) / 1000);
}

/** Link para abrir o Sintoniza já no modo TV, no canal atual (QR lido pelo celular e mandado para a TV, ou digitado). */
export function linkAbrirNaTv(base, canalId, idioma) {
  const b = String(base).replace(/\/+$/, '');
  return `${b}/?${idioma === 'es' || idioma === 'en' ? `lang=${idioma}&` : ''}canal=${encodeURIComponent(canalId)}&tv=1`;
}

/** Matriz booleana do QR (nível M, versão automática). */
export function matrizQr(texto) {
  const q = qrcode(0, 'M');
  q.addData(texto, 'Byte');
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
}
