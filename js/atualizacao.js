// Detecta SW novo (sw.js carimbado a cada publicação com código novo) e oferece recarregar.
// Não recarrega à força com vídeo tocando: só sozinho se a aba estiver oculta; senão mostra um aviso discreto.

/** Decide o que fazer quando um SW novo assume a página. Pura (testada). */
export function decidir({ tinhaControlador, oculto, jaAvisou }) {
  if (!tinhaControlador || jaAvisou) return 'nada'; // primeira instalação não é "versão nova"
  return oculto ? 'recarregar' : 'avisar';
}

export function montarAvisoAtualizacao(t, aoAtualizar) {
  const el = document.createElement('div');
  el.className = 'nova-versao';
  el.setAttribute('role', 'status');
  const txt = Object.assign(document.createElement('span'), { className: 'nova-versao-txt', textContent: t('atualizacao.disponivel') });
  const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'nova-versao-btn', textContent: t('atualizacao.atualizar') });
  const fechar = Object.assign(document.createElement('button'), { type: 'button', className: 'nova-versao-fechar', textContent: '×' });
  fechar.setAttribute('aria-label', t('atualizacao.depois'));
  btn.addEventListener('click', aoAtualizar);
  fechar.addEventListener('click', () => el.remove());
  el.append(txt, btn, fechar);
  document.body.append(el);
  return el;
}

export function vigiarAtualizacao({ t, sw = navigator.serviceWorker, recarregar = () => location.reload(), intervaloMs = 60 * 60_000 } = {}) {
  if (!sw) return;
  const tinhaControlador = Boolean(sw.controller);
  let jaAvisou = false;
  sw.addEventListener('controllerchange', () => {
    const acao = decidir({ tinhaControlador, oculto: document.visibilityState === 'hidden', jaAvisou });
    if (acao === 'nada') return;
    jaAvisou = true;
    if (acao === 'recarregar') recarregar(); else montarAvisoAtualizacao(t, recarregar);
  });
  sw.register('sw.js').then((reg) => {
    // TVs e abas que ficam abertas por dias: confere de hora em hora se há publicação nova.
    if (intervaloMs) setInterval(() => reg.update().catch(() => {}), intervaloMs);
  }).catch(() => {});
}
