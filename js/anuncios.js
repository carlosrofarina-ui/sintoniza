import { anunciosPermitidos, cmpPermitida } from './config.js';

const ADS_JS = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
// CMP certificada do Google (Privacy & messaging). Precisa vir antes do AdSense.
export const urlCmp = (client) => `https://fundingchoicesmessages.google.com/i/${encodeURIComponent(client.replace(/^ca-/, ''))}?ers=1`;

function carregarScript(doc, src) {
  const js = doc.createElement('script');
  js.async = true; js.src = src;
  if (src.startsWith(ADS_JS)) js.crossOrigin = 'anonymous';
  doc.head.append(js);
  return js;
}

/**
 * Espaços de anúncio. Desligado (padrão), modo kids ou canal infantil: nenhum espaço é
 * exibido e nenhum script é carregado. Chame aplicar(canal) a cada troca de canal.
 */
export function montarAnuncios(config, modoKids, t, doc = document) {
  const slots = [...doc.querySelectorAll('.anuncio[data-slot]')];
  let carregado = false;
  const limpar = () => slots.forEach((s) => { s.hidden = true; s.replaceChildren(); s.removeAttribute('aria-label'); });
  function aplicar(canal) {
    if (!anunciosPermitidos(config, modoKids, canal)) { limpar(); return false; }
    if (slots.every((s) => !s.hidden && s.childElementCount)) return true;
    if (!carregado) {
      if (cmpPermitida(config)) carregarScript(doc, urlCmp(config.ads.client));
      carregarScript(doc, `${ADS_JS}?client=${encodeURIComponent(config.ads.client)}`);
      carregado = true;
    }
    for (const s of slots) {
      s.hidden = false; // dimensões fixas no CSS: espaço reservado antes do anúncio chegar
      s.setAttribute('aria-label', t('anuncio.rotulo'));
      const rot = doc.createElement('span'); rot.className = 'anuncio-rotulo'; rot.textContent = t('anuncio.rotulo');
      const ins = doc.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.dataset.adClient = config.ads.client;
      ins.dataset.adSlot = config.ads.slots?.[s.dataset.slot] ?? '';
      s.replaceChildren(rot, ins);
      const w = doc.defaultView; if (w) (w.adsbygoogle = w.adsbygoogle || []).push({});
    }
    return true;
  }
  limpar();
  return { aplicar };
}
