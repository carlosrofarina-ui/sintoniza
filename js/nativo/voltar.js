// nativo:voltar — botão Voltar do Android (@capacitor/app, evento backButton). Ordem:
// trava infantil ativa → ignora; diálogo aberto → fecha; tela cheia → sai; modo cinema → sai;
// painel de foco → fecha; senão volta ao canal anterior; sem histórico → "Voltar de novo para sair"
// (2 s) → App.exitApp(). Nada é desenhado sobre o player: o aviso usa o toast dos recursos.
import { chamar } from './cap.js';
import { toast } from '../recursos/ui.js';

export const JANELA_SAIR_MS = 2000;
const MAX_HISTORICO = 20;

/** Lógica pura. `doc` descreve o estado da página; devolve a ação a tomar. */
export function decidirVoltar(doc, historico, agora, ultimoAvisoSair) {
  if (doc.travado) return { acao: 'ignorar' };
  if (doc.dialogo) return { acao: 'fecharDialogo' };
  if (doc.telaCheia) return { acao: 'sairTelaCheia' };
  if (doc.cinema) return { acao: 'sairCinema' };
  if (doc.foco) return { acao: 'fecharFoco' };
  if (historico.length > 1) return { acao: 'canalAnterior', id: historico[historico.length - 2] };
  if (agora - ultimoAvisoSair <= JANELA_SAIR_MS) return { acao: 'sair' };
  return { acao: 'avisarSair' };
}

export function registrarCanal(historico, id) {
  if (historico[historico.length - 1] === id) return historico;
  const h = historico.filter((x) => x !== id); h.push(id);
  return h.slice(-MAX_HISTORICO);
}

function estadoDoc() {
  const d = document;
  return {
    travado: d.documentElement.classList.contains('trava-ativa'),
    dialogo: d.querySelector('dialog[open]'),
    telaCheia: d.fullscreenElement,
    cinema: d.body.classList.contains('em-cinema'),
    foco: Boolean(d.getElementById('rec-foco') && !d.getElementById('rec-foco').hidden),
  };
}

export function ligarVoltar(app, { t, sintonizar, agora = () => Date.now(), lerDoc = estadoDoc, avisar = toast } = {}) {
  let historico = [], ultimoAviso = -Infinity, voltando = false;
  const api = { aoSintonizar(id) { if (!voltando) historico = registrarCanal(historico, id); }, get historico() { return historico; } };
  if (!app) return api;
  app.addListener?.('backButton', () => {
    const doc = lerDoc();
    const d = decidirVoltar(doc, historico, agora(), ultimoAviso);
    switch (d.acao) {
      case 'fecharDialogo': doc.dialogo.close(); break;
      case 'sairTelaCheia': document.exitFullscreen?.(); break;
      case 'sairCinema': document.getElementById('cinema')?.click(); break;
      case 'fecharFoco': document.querySelector('#rec-foco .rec-fechar')?.click(); break;
      case 'canalAnterior': historico = historico.slice(0, -1); voltando = true; try { sintonizar(d.id); } finally { voltando = false; } break;
      case 'avisarSair': ultimoAviso = agora(); avisar(t('nativo.voltarSair'), JANELA_SAIR_MS); break;
      case 'sair': chamar(app, 'exitApp'); break;
      default: break;
    }
  });
  return api;
}
