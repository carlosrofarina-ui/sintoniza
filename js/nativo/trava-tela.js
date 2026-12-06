// nativo:trava-tela — fixação de tela (Activity.startLockTask/stopLockTask) pelo plugin próprio
// TravaTela (app/android/app/src/main/java/app/sintonizaplay/plugins/TravaTelaPlugin.java). Ligado à trava infantil (js/recursos/trava-kids.js).
// No navegador é no-op: a trava continua só com `inert` em volta do player.
import { chamar } from './cap.js';

export function criarTravaTela(travaTela) {
  return {
    disponivel: Boolean(travaTela),
    aoMudar(ativo) { if (travaTela) return chamar(travaTela, ativo ? 'fixar' : 'soltar'); },
  };
}
