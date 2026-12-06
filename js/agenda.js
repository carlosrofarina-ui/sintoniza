// Sincronização "ao vivo": função pura do relógio, igual para todos os espectadores.

const validos = (canal) =>
  (canal?.episodios ?? []).filter((e) => e.embeddable !== false && e.duracao > 0);

export function duracaoTotal(canal) {
  return validos(canal).reduce((s, e) => s + e.duracao, 0);
}

const mod = (a, n) => ((a % n) + n) % n;
const DIA_S = 86_400;
const BLOCO_LIVE_MS = 3 * 3600_000;

/** Códigos de erro do IFrame que fazem pular o item (inexistente, HTML5, removido, não incorporável). */
export const ERROS_PULAR = new Set([2, 5, 100, 101, 150, 153]); // 153: sem referência de origem (embed recusado)

/** O canal está tocando a live 24h? (no ar segundo o monitor e sem falha neste navegador) */
export const emLive = (canal) => Boolean(canal?.live?.noAr && canal.live.videoId && !canal.live.falhou);

const episodioLive = (canal) => ({ videoId: canal.live.videoId, titulo: canal.live.titulo ?? canal.nome ?? '',
  canal: canal.live.canal ?? canal.live.nome ?? '', duracao: DIA_S, live: true });

/** Episódio no ar em `agoraMs`, com o segundo exato de início. */
export function pontoAtual(canal, epocaMs, agoraMs) {
  if (emLive(canal)) {
    const e = episodioLive(canal);
    return { episodio: e, indice: -1, startSeconds: undefined, restante: Infinity, inicioMs: agoraMs, proximo: e, live: true };
  }
  const eps = validos(canal);
  const total = eps.reduce((s, e) => s + e.duracao, 0);
  if (!total) return null;
  let t = mod(Math.floor((agoraMs - epocaMs) / 1000) - (canal.deslocamento ?? 0), total);
  for (let i = 0; i < eps.length; i++) {
    const e = eps[i];
    if (t < e.duracao) {
      return { episodio: e, indice: i, startSeconds: t, restante: e.duracao - t,
        inicioMs: agoraMs - t * 1000, proximo: eps[(i + 1) % eps.length] };
    }
    t -= e.duracao;
  }
  return null;
}

/** Blocos de programação que cruzam [deMs, ateMs). */
export function programacao(canal, epocaMs, deMs, ateMs) {
  if (emLive(canal)) { // blocos de 3 h alinhados à época: rótulo sempre visível e chaves estáveis
    const e = episodioLive(canal), dia = BLOCO_LIVE_MS, blocos = [];
    for (let ini = epocaMs + Math.floor((deMs - epocaMs) / dia) * dia; ini < ateMs; ini += dia) blocos.push({ episodio: e, inicio: ini, fim: ini + dia, live: true });
    return blocos;
  }
  const eps = validos(canal);
  const p = pontoAtual(canal, epocaMs, deMs);
  if (!p) return [];
  const blocos = [];
  let i = p.indice;
  let inicio = p.inicioMs;
  while (inicio < ateMs && blocos.length < 500) {
    const e = eps[i];
    const fim = inicio + e.duracao * 1000;
    blocos.push({ episodio: e, inicio, fim });
    inicio = fim;
    i = (i + 1) % eps.length;
  }
  return blocos;
}

/**
 * Se o item no ar falhou neste navegador, devolve o próximo item válido da programação,
 * tocando do início a partir de agora; `null` se nenhum item do canal funciona.
 */
export function pularFalhas(canal, ponto, falhas, agoraMs) {
  if (!ponto || ponto.live || !falhas.has(ponto.episodio.videoId)) return ponto;
  const eps = validos(canal);
  for (let k = 1; k <= eps.length; k++) {
    const i = (ponto.indice + k) % eps.length, e = eps[i];
    if (falhas.has(e.videoId)) continue;
    let prox = e;
    for (let j = 1; j < eps.length; j++) { const x = eps[(i + j) % eps.length]; if (!falhas.has(x.videoId)) { prox = x; break; } }
    return { episodio: e, indice: i, startSeconds: 0, restante: e.duracao, inicioMs: agoraMs, proximo: prox, pulado: true };
  }
  return null;
}
