// nativo:admob — banner do AdMob no app Android, SÓ se o dono ligar no painel E o APK tiver o plugin
// (@capacitor-community/admob, que não vem instalado: ver docs/anuncios-csp.md). Sem plugin: no-op.
// O banner fica no rodapé da tela (BOTTOM_CENTER), longe do player, e some no modo/canal infantil.
import { chamar } from './cap.js';

export function criarAdmob(p) {
  let iniciado = null;
  return {
    async mostrar(banner) {
      if (!p) return;
      iniciado ??= chamar(p, 'initialize', { initializeForTesting: false });
      await iniciado;
      await chamar(p, 'showBanner', { adId: banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, npa: true });
    },
    esconder() { if (p) chamar(p, 'hideBanner'); },
  };
}
