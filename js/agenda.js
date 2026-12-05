// Sincronização "ao vivo": função pura do relógio, igual para todos os espectadores.

const validos = (canal) =>
  (canal?.episodios ?? []).filter((e) => e.embeddable !== false && e.duracao > 0);

export function duracaoTotal(canal) {
  return validos(canal).reduce((s, e) => s + e.duracao, 0);
}

const mod = (a, n) => ((a % n) + n) % n;

/** Episódio no ar em `agoraMs`, com o segundo exato de início. */
export function pontoAtual(canal, epocaMs, agoraMs) {
  const eps = validos(canal);
  const total = eps.reduce((s, e) => s + e.duracao, 0);
  if (!total) return null;
  let t = mod(Math.floor((agoraMs - epocaMs) / 1000), total);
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
