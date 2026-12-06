// Player resiliente (puro, testado em tests/resiliencia.test.mjs): decide o que fazer quando um vídeo falha
// (erro do IFrame API ou travado sem tocar) e vigia o "travou". Sem DOM: o app.js executa a decisão.
export const LIMITE_PULOS = 3;      // pulos seguidos no mesmo canal antes do "sem sinal"
export const TRAVA_MS = 15_000;     // tempo sem tocar (unstarted/buffering) que conta como falha
export const ERRO_TRAVOU = 900;     // código nosso (não é do YouTube) para "travou sem tocar" no coletor
const TOCANDO = 1, TERMINOU = 0, PAUSADO = 2;

/**
 * falha(canalId, {live}) → 'pular' | 'semSinal' | 'reconectar' | 'desistirLive'
 * tocando(canalId) zera a sequência. armar()/aoEstado(s)/desarmar() controlam o vigia de travamento.
 */
export function criarResiliencia({ limite = LIMITE_PULOS, travaMs = TRAVA_MS, aoTravar = () => {},
  relogio = globalThis, oculta = () => globalThis.document?.hidden === true } = {}) {
  const seguidas = new Map(); // canal → falhas seguidas
  let timer = null;
  const desarmar = () => { if (timer != null) { relogio.clearTimeout(timer); timer = null; } };
  const armar = () => {
    desarmar();
    timer = relogio.setTimeout(() => { timer = null; if (!oculta()) aoTravar(); }, travaMs);
  };
  return {
    falha(canal, { live = false } = {}) {
      const n = (seguidas.get(canal) ?? 0) + 1;
      seguidas.set(canal, n);
      if (live) return n === 1 ? 'reconectar' : 'desistirLive';
      return n > limite ? 'semSinal' : 'pular';
    },
    tocando(canal) { seguidas.delete(canal); },
    zerar(canal) { seguidas.delete(canal); },
    armar,
    desarmar,
    /** Estados do IFrame API: tocando/pausado/terminou desarmam; não-iniciado e buffering armam (se ainda não). */
    aoEstado(s) {
      if (s === TOCANDO || s === PAUSADO || s === TERMINOU) desarmar();
      else if (timer == null) armar();
    },
  };
}
