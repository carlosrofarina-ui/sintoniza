// Medição de audiência anônima (painel do Sintoniza). Sem cookies, sem id, sem IP guardado:
// cada evento vira +1 num contador por hora/canal no nosso servidor (scripts/painel/coletor.py).
// Respeita Do Not Track e Global Privacy Control: com eles ligados, nada é enviado.
// Usa navigator.sendBeacon (não bloqueia a página); em text/plain para não precisar de CORS no app.
const CODIGOS = new Set([2, 5, 100, 101, 150, 153, 900]); // 900: travou sem tocar (js/resiliencia.js)
const VIDEO = /^[A-Za-z0-9_-]{11}$/;
const PLAYING = 1;

// Emuladores Android (CI: smoke nativo) e navegadores automatizados (Playwright/Selenium) nunca medem:
// eventos de teste no coletor de produção viraram "747 erros no 102 Cantigas" (item 41).
const EMULADOR = /\bsdk_gphone|Android SDK built for|\bgeneric_x86|\bEmulator\b/i;
export function ambienteDeTeste(nav = globalThis.navigator) {
  return nav?.webdriver === true || EMULADOR.test(nav?.userAgent ?? '');
}

export function semRastreio(nav = globalThis.navigator, win = globalThis) {
  return nav?.doNotTrack === '1' || win?.doNotTrack === '1' || nav?.globalPrivacyControl === true;
}

/**
 * @param {object} o
 * @param {string} o.endpoint  URL do coletor ('api/evento' no site; absoluta no app)
 * @param {string} o.idioma    'pt-BR' | 'es' | 'en'
 * @param {() => 'site'|'app'|'tv'} o.plataforma
 * @param {() => string|null} o.canalAtual
 * @param {boolean} [o.nativo] app Capacitor: envia app_aberto ao iniciar
 * @param {boolean} [o.modoKids] modo infantil: nada é medido (nem erro do player)
 * @param {(canalId: string) => boolean} [o.canalInfantil] canal infantil: nada é medido sobre ele, em qualquer modo
 */
export function criarAudiencia({ endpoint, idioma, plataforma, canalAtual, nativo = false, modoKids = false, canalInfantil = () => false,
  nav = globalThis.navigator, win = globalThis, relogio = globalThis } = {}) {
  const ativo = !modoKids && Boolean(endpoint) && typeof nav?.sendBeacon === 'function' && !semRastreio(nav, win) && !ambienteDeTeste(nav);
  const lang = idioma === 'es' || idioma === 'en' ? idioma : 'pt-BR';
  const enviar = (tipo, extra = {}) => {
    if (!ativo) return;
    const canal = 'canal' in extra ? extra.canal : canalAtual?.();
    if (canal && canalInfantil(canal)) return; // canais infantis nunca são medidos (privacidade de crianças)
    const ev = { tipo, ...(canal ? { canal } : {}), plataforma: plataforma?.() ?? 'site', idioma: lang };
    if (extra.codigo != null) ev.codigo = extra.codigo;
    if (extra.video) ev.video = extra.video; // id público do YouTube (moderação); o coletor só aceita se for do canal
    try { nav.sendBeacon(endpoint, new Blob([JSON.stringify(ev)], { type: 'text/plain' })); } catch { /* medição nunca quebra o site */ }
  };
  let timer = null, caiu = false;
  const parar = () => { if (timer != null) { relogio.clearInterval(timer); timer = null; } };
  if (ativo) {
    win.addEventListener?.('offline', () => { caiu = true; });
    win.addEventListener?.('online', () => { if (caiu) { caiu = false; enviar('offline', { canal: null }); } });
    if (nativo) enviar('app_aberto', { canal: null });
  }
  return {
    sintonia: (canal) => enviar('sintonia', { canal }),
    /** Estado do IFrame API: 1 = tocando. Conta 1 bloco por minuto tocado. */
    aoEstado(s) {
      if (!ativo) return;
      if (s === PLAYING) { if (timer == null) timer = relogio.setInterval(() => enviar('tempo_assistido'), 60_000); }
      else parar();
    },
    /** Erro do player (código do IFrame API ou 900 = travou); `video` opcional, só se tiver o formato do YouTube. */
    erro: (codigo, video) => { if (CODIGOS.has(codigo)) enviar('erro_player', { codigo, ...(typeof video === 'string' && VIDEO.test(video) ? { video } : {}) }); },
  };
}
