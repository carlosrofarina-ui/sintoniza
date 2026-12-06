// Páginas estáticas de compartilhamento (/c/<id>/index.html): o WhatsApp não roda JS, então a prévia
// (Open Graph/Twitter Card) precisa estar no HTML. Cada página redireciona na hora para /?canal=<id>
// com meta refresh (sem script inline: CSP 'none' para scripts). Funções puras, testadas em tests/compartilhar.test.mjs.

export const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const limpar = (b) => b.replace(/\/+$/, '');
const RESUMO = 'Programação contínua de canais do YouTube, como na TV.';

export function descricaoCanal({ categoria, programa, hora, live = false }) {
  if (!programa) return `${categoria} · ${RESUMO}`;
  return `${categoria} · ${live ? 'ao vivo 24h agora' : `no ar às ${hora}`}: ${programa}. ${RESUMO}`;
}

export function metasHome(base) {
  const b = limpar(base);
  return { 'og:url': `${b}/`, 'og:image': `${b}/img/og/home.jpg`, 'twitter:image': `${b}/img/og/home.jpg` };
}

export function paginaCanal({ canal, base, categoria, programa, hora, live = false }) {
  const b = limpar(base);
  const id = encodeURIComponent(canal.id);
  const destino = `/?canal=${id}`;
  const titulo = `Canal ${canal.numero} ${canal.nome} ao vivo | Sintoniza Play`;
  const desc = descricaoCanal({ categoria, programa, hora, live });
  const img = `${b}/img/og/${id}.jpg`;
  const m = (k, v, attr = 'property') => `<meta ${attr}="${k}" content="${escHtml(v)}">`;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
<meta http-equiv="refresh" content="0; url=${destino}">
<title>${escHtml(titulo)}</title>
<meta name="description" content="${escHtml(desc)}">
<link rel="canonical" href="${b}${destino}">
<link rel="icon" href="/img/icone.svg" type="image/svg+xml">
${m('og:type', 'website')}
${m('og:site_name', 'Sintoniza Play')}
${m('og:locale', 'pt_BR')}
${m('og:title', titulo)}
${m('og:description', desc)}
${m('og:url', `${b}/c/${id}/`)}
${m('og:image', img)}
${m('og:image:width', '1200')}
${m('og:image:height', '630')}
${m('og:image:alt', `Sintoniza Play — Canal ${canal.numero} ${canal.nome}`)}
${m('twitter:card', 'summary_large_image', 'name')}
${m('twitter:title', titulo, 'name')}
${m('twitter:description', desc, 'name')}
${m('twitter:image', img, 'name')}
<link rel="stylesheet" href="/css/legal.css">
</head>
<body>
<main>
<h1>${escHtml(`Canal ${canal.numero} ${canal.nome}`)}</h1>
<p>${escHtml(desc)}</p>
<p><a href="${destino}">Assistir agora no Sintoniza Play</a></p>
</main>
</body>
</html>
`;
}
