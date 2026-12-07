// recurso:compartilhar — botão #compartilhar: mensagem curta e bonita (i18n) com link da página do canal
// (/c/<id>/, com prévia Open Graph). Ordem: share nativo do app (@capacitor/share) → Web Share API →
// painel em linha na barra (WhatsApp + copiar). O painel fica ABAIXO do vídeo, dentro da .barra-ctrl:
// nada sobre o iframe (sem <dialog> modal, cujo fundo cobriria o player).
import { baseCompartilhar, linkCanal, mensagemCompartilhar, urlWhatsApp } from '../compartilhar-texto.js';

const SVG = 'http://www.w3.org/2000/svg';
function icone(d, extra = {}) {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  for (const [k, v] of Object.entries(extra)) s.setAttribute(k, v);
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); s.append(p); return s;
}
const el = (tag, at = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); e.append(...filhos); return e; };
// balão do WhatsApp (contorno próprio, sem a marca registrada)
const BALAO = 'M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5zM9.2 8.4c.3 0 .5 0 .7.5l.7 1.6c.1.2 0 .4-.1.6l-.5.6c.6 1.2 1.6 2.2 2.8 2.8l.6-.5c.2-.2.4-.2.6-.1l1.6.7c.4.2.5.4.5.7 0 1-1 1.9-2 1.9-3.6-.3-6.5-3.2-6.8-6.8 0-1 .9-2 1.9-2z';
const CORRENTE = 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1';
const COPIAR = 'M9 9h10v11H9zM5 15V4h10';

/** Escolhe o caminho de compartilhamento disponível. */
export function caminhoCompartilhar(w = globalThis) {
  if (w.Capacitor?.isNativePlatform?.() && w.Capacitor?.Plugins?.Share?.share) return 'nativo';
  if (typeof w.navigator?.share === 'function') return 'web';
  return 'painel';
}

export function montarCompartilhar({ t, aviso, config = {}, idioma = 'pt-BR', obter, barra = document.querySelector('.barra-ctrl'), botao = document.getElementById('compartilhar') }) {
  if (!botao || !barra) return null;
  const base = () => baseCompartilhar(config, location.origin);
  const dados = () => {
    const { canal, programa } = obter();
    const b = base();
    const link = b ? linkCanal(b, canal.id, idioma) : new URL(`?${idioma === 'es' || idioma === 'en' ? `lang=${idioma}&` : ''}canal=${encodeURIComponent(canal.id)}`, location.href).href;
    return { link, texto: mensagemCompartilhar(t, { canal, programa, link }), titulo: `Canal ${canal.numero} ${canal.nome} | Sintoniza Play` };
  };

  // ---------- painel em linha (sem Web Share) ----------
  const titulo = el('h2', { id: 'cmp-titulo', class: 'cmp-titulo' }, t('compartilhar.titulo'));
  const msg = el('p', { class: 'cmp-msg', id: 'cmp-msg' });
  const whats = el('a', { class: 'botao botao-forte cmp-whats', target: '_blank', rel: 'noopener noreferrer', href: '#' }, icone(BALAO, { class: 'cmp-ico-cheio' }), el('span', {}, t('compartilhar.whatsapp')));
  const copiarLink = el('button', { type: 'button', class: 'botao' }, icone(CORRENTE), el('span', {}, t('compartilhar.copiarLink')));
  const copiarMsg = el('button', { type: 'button', class: 'botao' }, icone(COPIAR), el('span', {}, t('compartilhar.copiarMensagem')));
  const fechar = el('button', { type: 'button', class: 'botao botao-leve botao-icone cmp-fechar', 'data-fechar': '', 'aria-label': t('compartilhar.fechar') }, icone('M6 6l12 12M18 6L6 18'));
  const painel = el('section', { id: 'cmp-painel', class: 'cmp-painel', 'aria-labelledby': 'cmp-titulo', 'data-fechar-voltar': '', hidden: '' },
    el('div', { class: 'cmp-cabeca' }, titulo, fechar),
    el('p', { class: 'cmp-rotulo', id: 'cmp-rotulo' }, t('compartilhar.previa')), msg,
    el('div', { class: 'cmp-acoes', role: 'group', 'aria-labelledby': 'cmp-titulo' }, whats, copiarLink, copiarMsg));
  msg.setAttribute('aria-labelledby', 'cmp-rotulo');
  barra.append(painel);
  botao.setAttribute('aria-controls', 'cmp-painel');
  botao.setAttribute('aria-expanded', 'false');

  const abrir = (sim) => {
    painel.hidden = !sim; barra.classList.toggle('cmp-aberta', sim); botao.setAttribute('aria-expanded', String(sim));
    if (sim) { const d = dados(); msg.textContent = d.texto; whats.href = urlWhatsApp(d.texto); whats.focus({ preventScroll: true }); painel.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
  };
  const copiar = async (txt, chave) => {
    try { await navigator.clipboard.writeText(txt); aviso(t(chave)); } catch { aviso(txt); }
  };
  copiarLink.addEventListener('click', () => copiar(dados().link, 'player.copiado'));
  copiarMsg.addEventListener('click', () => copiar(dados().texto, 'compartilhar.copiada'));
  fechar.addEventListener('click', () => { abrir(false); botao.focus(); });
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abrir(false); botao.focus(); } });

  botao.addEventListener('click', async () => {
    if (!painel.hidden) { abrir(false); return; }
    const d = dados(), via = caminhoCompartilhar(window);
    try {
      // texto já leva o link: passar url separado duplicaria o link no WhatsApp
      if (via === 'nativo') { await window.Capacitor.Plugins.Share.share({ title: d.titulo, text: d.texto, dialogTitle: t('compartilhar.titulo') }); return; }
      if (via === 'web') { await navigator.share({ title: d.titulo, text: d.texto }); return; }
    } catch (e) {
      if (e?.name === 'AbortError' || /cancel/i.test(e?.message ?? '')) return; // a pessoa desistiu
    }
    abrir(true);
  });
  return { abrir };
}
