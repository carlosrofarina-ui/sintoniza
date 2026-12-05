// recurso:foco-lembretes — utilitários de DOM compartilhados pelos recursos (toast, bipe, elementos).
export const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos);
  return e;
};

let regiao;
/** Aviso discreto dentro do site (role=status), some após alguns segundos. */
export function toast(texto, ms = 6000) {
  if (!regiao) { regiao = el('div', { class: 'rec-toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(regiao); }
  const item = el('p', { class: 'rec-toast', text: texto });
  regiao.append(item);
  setTimeout(() => item.remove(), ms);
}

let audio;
/** Bipe curto e baixo (WebAudio, sem arquivo). Falha silenciosamente. */
export function bipe() {
  try {
    audio ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime;
    o.frequency.value = 660; g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + 0.55);
  } catch { /* sem áudio */ }
}

export const emCampo = (e) => !!e.target.closest?.('input, select, textarea, [contenteditable], dialog');
export const icone = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.innerHTML = d; return s; };
