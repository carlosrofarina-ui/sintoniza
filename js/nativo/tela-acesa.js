// nativo:tela-acesa — mantém a tela ligada enquanto o vídeo toca (@capacitor-community/keep-awake).
// No navegador (plugin null) é no-op.
import { chamar } from './cap.js';

const TOCANDO = 1; // YT.PlayerState.PLAYING

export function criarTelaAcesa(keepAwake) {
  let acesa = false;
  return {
    aoEstado(estado) {
      if (!keepAwake) return;
      const querer = estado === TOCANDO;
      if (querer === acesa) return;
      acesa = querer;
      chamar(keepAwake, querer ? 'keepAwake' : 'allowSleep');
    },
    get acesa() { return acesa; },
  };
}
