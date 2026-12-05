// Wrapper fino da YouTube IFrame API (carregada sob demanda, host sem cookies).
let apiPronta = null;

function carregarApi() {
  if (apiPronta) return apiPronta;
  apiPronta = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => reject(new Error('iframe_api'));
    document.head.append(s);
  });
  return apiPronta;
}

export class Player {
  constructor(elemento, { aoTerminar, aoErro } = {}) {
    this.el = elemento; this.aoTerminar = aoTerminar; this.aoErro = aoErro;
    this.yt = null; this.mudo = true; this.volumeMax = 100;
  }

  async tocar(videoId, startSeconds) {
    const YT = await carregarApi();
    const ini = startSeconds == null ? {} : { startSeconds }; // live: sem startSeconds
    if (this.yt) { this.yt.loadVideoById({ videoId, ...ini }); this.#aplicarSom(); return; }
    await new Promise((resolve) => {
      this.yt = new YT.Player(this.el, {
        host: 'https://www.youtube-nocookie.com', videoId,
        playerVars: { autoplay: 1, ...(startSeconds == null ? {} : { start: Math.floor(startSeconds) }), playsinline: 1, rel: 0, modestbranding: 1, mute: 1 },
        events: {
          onReady: () => { this.#aplicarSom(); this.yt.playVideo(); resolve(); },
          onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED) this.aoTerminar?.(); },
          onError: (e) => this.aoErro?.(e.data),
        },
      });
      const f = this.yt.getIframe?.();
      if (f) f.title = 'Player de vídeo';
    });
  }

  tempo() { return this.yt?.getCurrentTime?.() ?? 0; }
  buscar(s) { this.yt?.seekTo?.(s, true); }
  alternarSom() { this.mudo = !this.mudo; this.#aplicarSom(); return !this.mudo; }
  limitarVolume(max) { this.volumeMax = max; this.#aplicarSom(); }
  /** Liga/desliga legendas do YouTube (módulo captions). Retorna o novo estado. */
  alternarLegendas(idioma = 'pt-BR') {
    this.legendas = !this.legendas;
    if (this.yt?.loadModule) {
      if (this.legendas) { this.yt.loadModule('captions'); this.yt.setOption?.('captions', 'track', { languageCode: idioma.split('-')[0] }); }
      else this.yt.unloadModule('captions');
    }
    return this.legendas;
  }
  parar() { this.yt?.stopVideo?.(); }
  #aplicarSom() {
    if (!this.yt?.mute) return;
    if (this.mudo) this.yt.mute(); else { this.yt.unMute(); this.yt.setVolume(this.volumeMax); }
  }
}
