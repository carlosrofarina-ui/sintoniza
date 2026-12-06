// Aplica tema salvo antes da pintura (arquivo externo por causa da CSP).
(function () {
  try {
    var t = localStorage.getItem('sintoniza:tema');
    if (t === 'claro' || t === 'escuro') document.documentElement.setAttribute('data-tema', t);
    if (new URLSearchParams(location.search).get('modo') === 'kids') document.documentElement.classList.add('kids');
  } catch (e) { /* sem storage */ }
  // recurso:app-tv — mesma regra de detectarTV/detectarNativo (js/recursos/app-tv.js), antes da pintura
  try {
    var r = document.documentElement, tv = new URLSearchParams(location.search).get('tv');
    if (tv === '1' || (tv !== '0' && matchMedia('(pointer: coarse) and (min-width: 960px)').matches && !navigator.maxTouchPoints)) r.classList.add('modo-tv');
    if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) r.classList.add('app-nativo');
  } catch (e) { /* sem matchMedia */ }
})();
