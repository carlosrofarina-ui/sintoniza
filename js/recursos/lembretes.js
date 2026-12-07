// recurso:lembretes — "Lembrar-me" nos blocos futuros do EPG + lista "Meus lembretes".
// Limitação: sem servidor/push. Os avisos só disparam com a aba aberta (setTimeout reagendado ao voltar à aba).
// No app Android (`nativo`, js/nativo/lembretes-nativos.js) viram notificações locais agendadas: disparam com o app fechado.
import { Lembretes, proximoAtraso, ANTECEDENCIA_MS } from './lembretes-logica.js';
import { el, toast, icone } from './ui.js';

const MAX_ATRASO = 2 ** 31 - 1;

export function montarLembretes({ t, idioma, botoes, st, sintonizar, nativo = null }) {
  const lembretes = new Lembretes(st);
  const quandoFmt = new Intl.DateTimeFormat(idioma, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const temNotificacao = () => 'Notification' in globalThis;

  const botao = el('button', { type: 'button', class: 'botao rec-botao', 'aria-haspopup': 'dialog' },
    icone('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'), el('span', { class: 'rec-rotulo-lembretes' }));
  botoes.append(botao);

  const lista = el('ul', { class: 'rec-lembretes' });
  const fechar = el('button', { type: 'button', class: 'botao', text: t('lembretes.fechar') });
  const dlg = el('dialog', { class: 'rec-dialogo', 'aria-labelledby': 'rec-lem-titulo' },
    el('h2', { id: 'rec-lem-titulo', text: t('lembretes.titulo') }),
    el('p', { class: 'rec-nota', text: t('lembretes.limitacao') }), lista, el('div', { class: 'rec-dialogo-acoes' }, fechar));
  document.body.append(dlg);
  fechar.addEventListener('click', () => dlg.close());
  botao.addEventListener('click', () => { desenhar(); dlg.showModal(); });

  function rotular() {
    const n = lembretes.lista.length;
    botao.querySelector('.rec-rotulo-lembretes').textContent = n ? t('lembretes.botaoN', { n }) : t('lembretes.botao');
  }
  function desenhar() {
    lista.replaceChildren();
    if (!lembretes.lista.length) lista.append(el('li', { class: 'rec-vazio', text: t('lembretes.vazio') }));
    for (const l of lembretes.lista) {
      const cancelar = el('button', { type: 'button', class: 'botao botao-leve', text: t('lembretes.cancelar'), 'aria-label': t('lembretes.cancelarRotulo', { titulo: l.titulo }) });
      cancelar.addEventListener('click', () => { lembretes.remover(l.id); desenhar(); rotular(); agendar(); fechar.focus(); toast(t('lembretes.cancelado', { titulo: l.titulo })); });
      lista.append(el('li', {}, el('span', { class: 'rec-lem-quando', text: quandoFmt.format(l.inicio) }),
        el('span', { class: 'rec-lem-texto' }, el('strong', { text: l.titulo }), el('span', { text: l.canal })), cancelar));
    }
  }

  function avisar(l, comecou = false) {
    const minutos = comecou ? 0 : Math.max(0, Math.round((l.inicio - Date.now()) / 60_000));
    const corpo = minutos ? t('lembretes.emMinutos', { titulo: l.titulo, canal: l.canal, min: minutos }) : t('lembretes.comecou', { titulo: l.titulo, canal: l.canal });
    let mostrado = Boolean(nativo?.ativo); // no app a notificação local já foi agendada pelo sistema
    if (!mostrado && temNotificacao() && Notification.permission === 'granted') {
      try {
        const n = new Notification(t(comecou ? 'lembretes.comecouTitulo' : 'lembretes.notificacaoTitulo'), { body: corpo, tag: l.id, icon: 'img/icone.svg' });
        n.onclick = () => { globalThis.focus?.(); sintonizar(l.canalId); n.close(); };
        mostrado = true;
      } catch { /* alguns navegadores móveis exigem service worker: cai no toast */ }
    }
    if (!mostrado || document.visibilityState === 'visible') toast(corpo, 12_000);
  }

  let timer = 0;
  function agendar() {
    clearTimeout(timer);
    const agora = Date.now();
    // "começou agora" primeiro: se os dois vencem juntos (aba voltou tarde), só ele aparece
    for (const l of lembretes.comecando(agora)) { avisar(l, true); lembretes.marcarComecou(l.id); }
    for (const l of lembretes.devidos(agora)) { avisar(l); lembretes.marcarAvisado(l.id); }
    lembretes.limpar(agora); rotular();
    nativo?.sincronizar(lembretes.lista, agora);
    const atraso = proximoAtraso(lembretes.lista, agora);
    if (atraso != null) timer = setTimeout(agendar, Math.min(MAX_ATRASO, Math.max(1000, atraso)));
  }
  // Abas em segundo plano têm timers atrasados/congelados: reagenda ao voltar.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') agendar(); });
  globalThis.addEventListener('focus', agendar);

  /** Acrescenta o botão "Lembrar-me" ao detalhe de um bloco futuro do EPG. */
  function aoDetalhe(d, box) {
    if (!d.futuro || !d.canalId || !Number.isFinite(d.inicio)) return;
    const b = el('button', { type: 'button', class: 'botao rec-lembrar', 'aria-pressed': 'false' }, icone('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'), el('span'));
    const marcar = () => { const on = lembretes.tem(d.canalId, d.inicio); b.setAttribute('aria-pressed', String(on)); b.lastChild.textContent = t(on ? 'lembretes.lembrado' : 'lembretes.lembrar'); };
    b.addEventListener('click', async () => {
      if (lembretes.tem(d.canalId, d.inicio)) { lembretes.remover(`${d.canalId}@${d.inicio}`); toast(t('lembretes.cancelado', { titulo: d.titulo })); }
      else {
        let permitido = false;
        if (nativo?.ativo) permitido = await nativo.pedirPermissao();
        else if (!lembretes.lista.length && temNotificacao() && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignora */ } } // permissão só ao criar o 1º lembrete; nunca ao abrir o site
        lembretes.adicionar({ canalId: d.canalId, canal: d.canal, titulo: d.titulo, inicio: d.inicio }, Date.now());
        const semPermissao = nativo?.ativo ? !permitido : !temNotificacao() || Notification.permission !== 'granted';
        toast(t(semPermissao ? 'lembretes.criadoSemNotificacao' : 'lembretes.criado', { titulo: d.titulo, min: ANTECEDENCIA_MS / 60_000 }));
      }
      marcar(); agendar();
    });
    marcar();
    box.querySelector('.detalhe-fechar')?.before(b) ?? box.append(b);
  }

  agendar();
  return { aoDetalhe };
}
