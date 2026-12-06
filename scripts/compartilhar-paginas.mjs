// Páginas estáticas de compartilhamento (/c/<id>/index.html): o WhatsApp não roda JS, então a prévia
// (Open Graph/Twitter Card) precisa estar no HTML. Cada página redireciona na hora para /?canal=<id>
// com meta refresh (sem script inline: CSP 'none' para scripts). Funções puras, testadas em tests/compartilhar.test.mjs.

export const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const limpar = (b) => b.replace(/\/+$/, '');
// Textos por idioma (pt-BR padrão; es = espanhol latino neutro, item 37).
const TX = {
  'pt-BR': { lang: 'pt-BR', locale: 'pt_BR', resumo: 'Programação contínua de canais do YouTube, como na TV.', aoVivo: 'ao vivo 24h agora',
    noAr: (h) => `no ar às ${h}`, titulo: (n, nome) => `Canal ${n} ${nome} ao vivo | Sintoniza Play`, assistir: 'Assistir agora no Sintoniza Play',
    home: 'Sintoniza Play — TV ao vivo com canais do YouTube', homeDesc: 'Canais temáticos com programação contínua. Escolha um canal e assista ao que está passando agora.' },
  es: { lang: 'es', locale: 'es_419', resumo: 'Programación continua de canales de YouTube, como en la tele.', aoVivo: 'en vivo 24 h ahora',
    noAr: (h) => `al aire a las ${h}`, titulo: (n, nome) => `Canal ${n} ${nome} en vivo | Sintoniza Play`, assistir: 'Ver ahora en Sintoniza Play',
    home: 'Sintoniza Play — TV en vivo con canales de YouTube', homeDesc: 'Canales temáticos con programación continua. Elige un canal y mira lo que está en el aire ahora.' },
};
const tx = (idioma) => TX[idioma] ?? TX['pt-BR'];
const prefixo = (idioma) => (idioma === 'es' ? '/es' : '');
const destinoDe = (idioma, canal) => (idioma === 'es' ? `/?lang=es${canal ? `&canal=${canal}` : ''}` : (canal ? `/?canal=${canal}` : '/'));

export function descricaoCanal({ categoria, programa, hora, live = false, idioma = 'pt-BR' }) {
  const x = tx(idioma);
  if (!programa) return `${categoria} · ${x.resumo}`;
  return `${categoria} · ${live ? x.aoVivo : x.noAr(hora)}: ${programa}. ${x.resumo}`;
}

export function metasHome(base) {
  const b = limpar(base);
  return { 'og:url': `${b}/`, 'og:image': `${b}/img/og/home.jpg`, 'twitter:image': `${b}/img/og/home.jpg` };
}

export function paginaCanal({ canal, base, categoria, programa, hora, live = false, idioma = 'pt-BR', css = 'css/legal.css' }) {
  const b = limpar(base), x = tx(idioma);
  const id = encodeURIComponent(canal.id);
  const destino = destinoDe(idioma, id);
  const titulo = x.titulo(canal.numero, canal.nome);
  const desc = descricaoCanal({ categoria, programa, hora, live, idioma });
  const img = `${b}/img/og/${id}.jpg`;
  const m = (k, v, attr = 'property') => `<meta ${attr}="${k}" content="${escHtml(v)}">`;
  return `<!DOCTYPE html>
<html lang="${x.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
<meta http-equiv="refresh" content="0; url=${escHtml(destino)}">
<title>${escHtml(titulo)}</title>
<meta name="description" content="${escHtml(desc)}">
<link rel="canonical" href="${escHtml(b + destino)}">
<link rel="icon" href="/img/icone.svg" type="image/svg+xml">
${m('og:type', 'website')}
${m('og:site_name', 'Sintoniza Play')}
${m('og:locale', x.locale)}
${m('og:title', titulo)}
${m('og:description', desc)}
${m('og:url', `${b}${prefixo(idioma)}/c/${id}/`)}
${m('og:image', img)}
${m('og:image:width', '1200')}
${m('og:image:height', '630')}
${m('og:image:alt', `Sintoniza Play — Canal ${canal.numero} ${canal.nome}`)}
${m('twitter:card', 'summary_large_image', 'name')}
${m('twitter:title', titulo, 'name')}
${m('twitter:description', desc, 'name')}
${m('twitter:image', img, 'name')}
<link rel="stylesheet" href="/${css}">
</head>
<body>
<main>
<h1>${escHtml(`Canal ${canal.numero} ${canal.nome}`)}</h1>
<p>${escHtml(desc)}</p>
<p><a href="${escHtml(destino)}">${x.assistir}</a></p>
</main>
</body>
</html>
`;
}

/** Prévia da home num idioma (/es/index.html): metas no idioma e redirecionamento para /?lang=es. */
export function paginaHome({ base, idioma = 'es', css = 'css/legal.css' }) {
  const b = limpar(base), x = tx(idioma), destino = destinoDe(idioma);
  const m = (k, v, attr = 'property') => `<meta ${attr}="${k}" content="${escHtml(v)}">`;
  return `<!DOCTYPE html>
<html lang="${x.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
<meta http-equiv="refresh" content="0; url=${escHtml(destino)}">
<title>${escHtml(x.home)}</title>
<meta name="description" content="${escHtml(x.homeDesc)}">
<link rel="canonical" href="${escHtml(b + destino)}">
<link rel="icon" href="/img/icone.svg" type="image/svg+xml">
${m('og:type', 'website')}
${m('og:site_name', 'Sintoniza Play')}
${m('og:locale', x.locale)}
${m('og:title', x.home)}
${m('og:description', x.homeDesc)}
${m('og:url', `${b}${prefixo(idioma)}/`)}
${m('og:image', `${b}/img/og/${idioma === 'es' ? 'home-es' : 'home'}.jpg`)}
${m('og:image:width', '1200')}
${m('og:image:height', '630')}
${m('twitter:card', 'summary_large_image', 'name')}
${m('twitter:title', x.home, 'name')}
${m('twitter:description', x.homeDesc, 'name')}
${m('twitter:image', `${b}/img/og/${idioma === 'es' ? 'home-es' : 'home'}.jpg`, 'name')}
<link rel="stylesheet" href="/${css}">
</head>
<body>
<main>
<h1>${escHtml(x.home)}</h1>
<p>${escHtml(x.homeDesc)}</p>
<p><a href="${escHtml(destino)}">${x.assistir}</a></p>
</main>
</body>
</html>
`;
}
