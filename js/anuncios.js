import { anunciosPermitidos } from './config.js';

/** Monta os espaços de anúncio. Desligado (padrão) ou kids: nada é exibido nem carregado. */
export function montarAnuncios(config, modoKids, t, doc = document) {
  const slots = [...doc.querySelectorAll('.anuncio[data-slot]')];
  if (!anunciosPermitidos(config, modoKids)) { slots.forEach((s) => { s.hidden = true; s.replaceChildren(); }); return false; }
  for (const s of slots) {
    s.hidden = false; // dimensões fixas no CSS: espaço reservado antes do anúncio chegar
    s.setAttribute('aria-label', t('anuncio.rotulo'));
    const rot = doc.createElement('span'); rot.className = 'anuncio-rotulo'; rot.textContent = t('anuncio.rotulo');
    const ins = doc.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.dataset.adClient = config.ads.client;
    ins.dataset.adSlot = config.ads.slots?.[s.dataset.slot] ?? '';
    s.replaceChildren(rot, ins);
  }
  const js = doc.createElement('script');
  js.async = true; js.crossOrigin = 'anonymous';
  js.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(config.ads.client)}`;
  js.addEventListener('load', () => slots.forEach(() => (window.adsbygoogle = window.adsbygoogle || []).push({})));
  doc.head.append(js);
  return true;
}
