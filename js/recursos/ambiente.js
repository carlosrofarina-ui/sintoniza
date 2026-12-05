// recurso:ambiente — player em tela cheia com relógio e "a seguir"; a interface some sem movimento do mouse.
import { el, icone } from './ui.js';

const OCIOSO_MS = 3000;

export function montarAmbiente({ t, idioma, moldura, botoes, info }) {
  const horaFmt = new Intl.DateTimeFormat(idioma, { hour: '2-digit', minute: '2-digit' });
  const botao = el('button', { type: 'button', class: 'botao rec-botao', 'aria-pressed': 'false', 'aria-keyshortcuts': 'Alt+Shift+A', title: t('ambiente.atalho') },
    icone('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>'), el('span', { text: t('ambiente.abrir') }));
  botoes.append(botao);

  const relogio = el('p', { class: 'rec-amb-relogio' });
  const seguir = el('p', { class: 'rec-amb-seguir' });
  const sair = el('button', { type: 'button', class: 'botao rec-amb-sair', text: t('ambiente.sair') });
  const camada = el('div', { class: 'rec-amb', hidden: true }, el('div', { class: 'rec-amb-info' }, relogio, seguir), sair);
  moldura.append(camada);

  let ativo = false, ocioso = 0, intervalo = 0;
  const atualizar = () => {
    relogio.textContent = horaFmt.format(Date.now());
    const i = info();
    seguir.textContent = i?.proximo ? t('ambiente.aSeguir', { hora: horaFmt.format(i.proximoMs), titulo: i.proximo }) : '';
  };
  const acordar = () => {
    if (!ativo) return;
    moldura.classList.remove('rec-ocioso');
    clearTimeout(ocioso);
    ocioso = setTimeout(() => moldura.classList.add('rec-ocioso'), OCIOSO_MS);
  };

  function entrar() {
    if (ativo) return;
    ativo = true; camada.hidden = false;
    moldura.classList.add('rec-ambiente');
    document.documentElement.classList.add('rec-ambiente-on');
    botao.setAttribute('aria-pressed', 'true');
    moldura.requestFullscreen?.().catch(() => {}); // sem permissão: o CSS cobre a janela inteira
    atualizar(); intervalo = setInterval(atualizar, 15_000);
    sair.focus({ preventScroll: true }); acordar();
  }
  function sairModo() {
    if (!ativo) return;
    ativo = false; camada.hidden = true;
    moldura.classList.remove('rec-ambiente', 'rec-ocioso');
    document.documentElement.classList.remove('rec-ambiente-on');
    botao.setAttribute('aria-pressed', 'false');
    clearInterval(intervalo); clearTimeout(ocioso);
    if (document.fullscreenElement === moldura) document.exitFullscreen?.().catch(() => {});
    botao.focus({ preventScroll: true });
  }

  botao.addEventListener('click', () => (ativo ? sairModo() : entrar()));
  sair.addEventListener('click', sairModo);
  for (const ev of ['mousemove', 'pointerdown', 'touchstart']) moldura.addEventListener(ev, acordar, { passive: true });
  document.addEventListener('keydown', (e) => { if (!ativo) return; if (e.key === 'Escape') { e.preventDefault(); sairModo(); } else acordar(); });
  document.addEventListener('fullscreenchange', () => { if (ativo && !document.fullscreenElement) sairModo(); });
  return { alternar: () => (ativo ? sairModo() : entrar()), get ativo() { return ativo; } };
}
