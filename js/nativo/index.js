// nativo — camada do app Android (Capacitor). No navegador tudo aqui é no-op: só age se
// window.Capacitor?.isNativePlatform?.() for verdadeiro. Os plugins são lidos de Capacitor.Plugins
// (injetado pelo runtime nativo), então o site não importa nenhum pacote npm do Capacitor.
import { criarTelaAcesa } from './tela-acesa.js';
import { criarLembretesNativos } from './lembretes-nativos.js';
import { ligarVoltar } from './voltar.js';
import { ligarLinks } from './links.js';
import { criarTravaTela } from './trava-tela.js';
import { criarAdmob } from './admob.js';
import { criarAvisosFavoritos } from './favoritos-nativos.js';
import { criarWidget } from './widget.js';

import { ehNativo, plugin } from './cap.js';

export { ehNativo, plugin, chamar } from './cap.js';

/**
 * Monta tudo o que é nativo. No navegador devolve no-ops (mesma forma do objeto).
 * @param {object} o { t, sintonizar(id), canais(): [{id, numero}] }
 */
export function montarNativo({ t, sintonizar, canais, cap = globalThis.Capacitor } = {}) {
  const telaAcesa = criarTelaAcesa(plugin('KeepAwake', cap));
  const travaTela = criarTravaTela(plugin('TravaTela', cap));
  const app = plugin('App', cap);
  const voltar = ligarVoltar(app, { t, sintonizar });
  const linkInicial = ligarLinks(app, { sintonizar, canais });
  return {
    nativo: ehNativo(cap),
    /** Promise do canal do deep link que abriu o app a frio (null no navegador/sem link). */
    linkInicial,
    aoEstado: (s) => telaAcesa.aoEstado(s),
    aoSintonizar: (id) => voltar.aoSintonizar(id),
    /** Fábrica para js/recursos/lembretes.js (que tem o seu próprio t, dos dicionários de recursos). */
    lembretes: (tRec) => criarLembretesNativos(plugin('LocalNotifications', cap), { t: tRec, sintonizar }),
    travaTela,
    /** Widget da tela inicial (Android): grava o resumo do canal sintonizado. */
    widget: criarWidget(plugin('Widget', cap)),
    favoritos: criarAvisosFavoritos(plugin('LocalNotifications', cap), { t, sintonizar, canais }),
  };
}
