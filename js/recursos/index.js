// recurso:foco-lembretes — ponto de montagem único. Nunca é chamado no modo kids.
import { traduzir, carregarDicionario } from '../i18n.js';
import { storageSeguro } from './armazenamento.js';
import { emCampo, el } from './ui.js';
import { montarFoco } from './foco.js';
import { montarAmbiente } from './ambiente.js';
import { montarLembretes } from './lembretes.js';

const dicionario = (idioma) => carregarDicionario(`recursos/${idioma}`).catch(() => ({}));

/**
 * @param {object} o { idioma, moldura, controles, info(): {proximo, proximoMs}, sintonizar(id), lembretesNativos?(t) }
 */
export async function montarRecursos({ idioma, moldura, controles, info, sintonizar, lembretesNativos }) {
  const [dic, reserva] = await Promise.all([dicionario(idioma), idioma === 'pt-BR' ? {} : dicionario('pt-BR')]);
  const t = (k, v) => traduzir(dic, k, v, reserva);
  const st = storageSeguro();
  const botoes = el('div', { class: 'rec-botoes', role: 'group', 'aria-label': t('recursos.grupo') });
  controles.append(botoes);
  const foco = montarFoco({ t, idioma, moldura, botoes, st });
  const ambiente = montarAmbiente({ t, idioma, moldura, botoes, info });
  const lembretes = montarLembretes({ t, idioma, botoes, st, sintonizar, nativo: lembretesNativos?.(t) });
  document.addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || emCampo(e)) return;
    if (e.code === 'KeyF') { e.preventDefault(); foco.alternar(); }
    else if (e.code === 'KeyA') { e.preventDefault(); ambiente.alternar(); }
  });
  return { aoDetalhe: lembretes.aoDetalhe };
}
