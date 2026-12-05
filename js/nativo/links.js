// nativo:links — deep links: sintoniza://canal/102 (número ou id) e https://…/?canal=<id> abrem o canal.
// No navegador o ?canal= já é tratado por js/app.js; aqui só o evento appUrlOpen do @capacitor/app.

/** Devolve o id do canal pedido na URL, ou null. */
export function canalDoLink(url, canais) {
  let u; try { u = new URL(url); } catch { return null; }
  let pedido = null;
  if (u.protocol === 'sintoniza:') {
    const partes = `${u.host}${u.pathname}`.split('/').filter(Boolean);
    if (partes[0] === 'canal' && partes[1]) pedido = decodeURIComponent(partes[1]);
  } else if (u.protocol === 'https:' || u.protocol === 'http:') pedido = u.searchParams.get('canal');
  if (!pedido) return null;
  const c = canais.find((x) => x.id === pedido) ?? canais.find((x) => String(x.numero) === pedido);
  return c?.id ?? null;
}

export function ligarLinks(app, { sintonizar, canais }) {
  app?.addListener?.('appUrlOpen', ({ url } = {}) => {
    const id = canalDoLink(url, canais());
    if (id) sintonizar(id);
  });
}
