// Aplica tema salvo antes da pintura (arquivo externo por causa da CSP).
(function () {
  try {
    var t = localStorage.getItem('sintoniza:tema');
    if (t === 'claro' || t === 'escuro') document.documentElement.setAttribute('data-tema', t);
    if (new URLSearchParams(location.search).get('modo') === 'kids') document.documentElement.classList.add('kids');
  } catch (e) { /* sem storage */ }
})();
