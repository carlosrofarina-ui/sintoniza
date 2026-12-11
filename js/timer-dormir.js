// Timer para dormir: 15/30/60/90 min. No último minuto, aviso discreto ao lado do seletor (nunca sobre o
// iframe) com "Mais 15 min" e "Cancelar"; no fim, pausa o player pela API do YouTube e a TV "dorme"
// (a ressincronização automática não volta a tocar) até o espectador escolher um canal ou dar play.
// Vale só nesta sessão (sessionStorage).

export const AVISO_MS = 60_000;
export const MAIS_MS = 15 * 60_000;
export const CHAVE_TIMER = 'sintoniza:timer';

/** 'off' | 'contando' | 'aviso' (último minuto) | 'fim'. */
export function fase(fim, agora) {
  if (!fim) return 'off';
  if (agora >= fim) return 'fim';
  return fim - agora <= AVISO_MS ? 'aviso' : 'contando';
}

export const adiar = (fim, agora) => Math.max(fim, agora) + MAIS_MS;

export function lerTimer(st, agora) {
  try {
    const v = JSON.parse(st?.getItem(CHAVE_TIMER) ?? 'null');
    if (!v || !Number.isFinite(v.fim) || v.fim <= agora) return null;
    return { fim: v.fim, min: Number(v.min) || 0 };
  } catch { return null; }
}

export function gravarTimer(st, v) {
  try { if (v) st?.setItem(CHAVE_TIMER, JSON.stringify(v)); else st?.removeItem(CHAVE_TIMER); } catch { /* sem storage: só em memória */ }
}

/**
 * Liga o seletor #timer ao aviso e à pausa.
 * @param {object} o { select, t, pausar(), aviso(msg), hora(ms) → 'HH:MM', sessao (sessionStorage), focarAviso (TV), agora }
 * @returns {{ dormindo(): boolean, acordar(): void, tique(): void }}
 */
export function montarTimerDormir({ select, t, pausar, aviso, hora, sessao, focarAviso = false, agora = () => Date.now() }) {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
  const ate = el('span', 'timer-ate'); ate.hidden = true;
  const painel = el('div', 'timer-aviso'); painel.id = 'timer-aviso'; painel.hidden = true;
  painel.setAttribute('role', 'group'); painel.setAttribute('aria-labelledby', 'timer-aviso-txt');
  const txt = el('p', 'timer-aviso-txt', t('timer.aviso')); txt.id = 'timer-aviso-txt';
  const mais = el('button', 'botao', t('timer.mais15')); mais.type = 'button'; mais.id = 'timer-mais';
  const cancelar = el('button', 'botao timer-cancelar', t('timer.cancelar')); cancelar.type = 'button'; cancelar.id = 'timer-cancelar';
  painel.append(txt, mais, cancelar);
  const rotulo = select.closest('.timer') ?? select;
  rotulo.after(ate, painel);

  let atual = lerTimer(sessao, agora()); let dormindo = false; let avisado = false;
  if (atual) select.value = String(atual.min);

  function definir(v) {
    atual = v; avisado = false; gravarTimer(sessao, v);
    ate.hidden = !v; ate.textContent = v ? t('timer.ate', { hora: hora(v.fim) }) : '';
    if (!v) { select.value = '0'; painel.hidden = true; }
  }
  if (atual) definir(atual);

  select.addEventListener('change', () => {
    const n = Number(select.value);
    dormindo = false;
    definir(n ? { fim: agora() + n * 60_000, min: n } : null);
    aviso(n ? t('timer.ativo', { n }) : t('timer.cancelado'));
  });
  mais.addEventListener('click', () => {
    if (!atual) return;
    const voltar = painel.contains(document.activeElement);
    definir({ ...atual, fim: adiar(atual.fim, agora()) }); painel.hidden = true;
    aviso(t('timer.adiado', { hora: hora(atual.fim) }));
    if (voltar) select.focus();
  });
  cancelar.addEventListener('click', () => {
    const voltar = painel.contains(document.activeElement);
    definir(null); aviso(t('timer.cancelado'));
    if (voltar) select.focus();
  });

  function tique() {
    if (!atual) return;
    const f = fase(atual.fim, agora());
    if (f === 'aviso' && !avisado) {
      avisado = true; painel.hidden = false; aviso(t('timer.aviso'));
      if (focarAviso) mais.focus({ preventScroll: false });
    } else if (f === 'fim') {
      const voltar = painel.contains(document.activeElement);
      definir(null); dormindo = true; pausar(); aviso(t('timer.desligada'));
      if (voltar) select.focus();
    }
  }
  setInterval(tique, 1000);
  return { dormindo: () => dormindo, acordar() { dormindo = false; }, tique };
}
