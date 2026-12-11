// Páginas estáticas de compartilhamento (/c/<id>/index.html): o WhatsApp não roda JS, então a prévia
// (Open Graph/Twitter Card) precisa estar no HTML. Cada página redireciona na hora para /?canal=<id>
// com meta refresh (sem script inline: CSP 'none' para scripts). Funções puras, testadas em tests/compartilhar.test.mjs.

import { jsonLd, ldCanal } from './seo.mjs';
import { svgCategoria } from '../js/icones.js';

export const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const limpar = (b) => b.replace(/\/+$/, '');
// Textos por idioma (pt-BR padrão; es = espanhol latino neutro, item 37; en = inglês, roadmap v3).
const TX = {
  'pt-BR': { lang: 'pt-BR', locale: 'pt_BR', resumo: 'Programação contínua de canais do YouTube, como na TV.', aoVivo: 'ao vivo 24h agora',
    noAr: (h) => `no ar às ${h}`, titulo: (n, nome) => `Canal ${n} ${nome} ao vivo | Sintoniza Play`, assistir: 'Assistir agora no Sintoniza Play',
    home: 'Sintoniza Play — TV ao vivo com canais do YouTube', homeDesc: 'Canais temáticos com programação contínua. Escolha um canal e assista ao que está passando agora.' },
  es: { lang: 'es', locale: 'es_419', resumo: 'Programación continua de canales de YouTube, como en la tele.', aoVivo: 'en vivo 24 h ahora',
    noAr: (h) => `al aire a las ${h}`, titulo: (n, nome) => `Canal ${n} ${nome} en vivo | Sintoniza Play`, assistir: 'Ver ahora en Sintoniza Play',
    home: 'Sintoniza Play — TV en vivo con canales de YouTube', homeDesc: 'Canales temáticos con programación continua. Elige un canal y mira lo que está en el aire ahora.' },
  en: { lang: 'en', locale: 'en_US', resumo: 'Nonstop programming of YouTube channels, like TV.', aoVivo: 'live 24h now',
    noAr: (h) => `on air at ${h}`, titulo: (n, nome) => `Channel ${n} ${nome} live | Sintoniza Play`, assistir: 'Watch now on Sintoniza Play',
    home: 'Sintoniza Play — Live TV with YouTube channels', homeDesc: "Themed channels with nonstop programming. Pick a channel and watch what's on now." },
};
/** Idiomas com páginas próprias em /<idioma>/ (a home PT fica na raiz). */
export const IDIOMAS_PREFIXO = ['es', 'en'];
const tx = (idioma) => TX[idioma] ?? TX['pt-BR'];
const comPrefixo = (idioma) => IDIOMAS_PREFIXO.includes(idioma);
const prefixo = (idioma) => (comPrefixo(idioma) ? `/${idioma}` : '');
const destinoDe = (idioma, canal) => (comPrefixo(idioma) ? `/?lang=${idioma}${canal ? `&canal=${canal}` : ''}` : (canal ? `/?canal=${canal}` : '/'));
const imgHome = (idioma) => (comPrefixo(idioma) ? `home-${idioma}` : 'home');

/** hreflang da home: uma versão por idioma + x-default (PT). */
export function alternativasHome(base) {
  const b = limpar(base);
  return [['pt-BR', `${b}/`], ['es', `${b}/es/`], ['en', `${b}/en/`], ['x-default', `${b}/`]];
}
const linksAlternativos = (b) => alternativasHome(b).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${escHtml(u)}">`).join('\n');

export function descricaoCanal({ categoria, programa, hora, live = false, idioma = 'pt-BR' }) {
  const x = tx(idioma);
  if (!programa) return `${categoria} · ${x.resumo}`;
  return `${categoria} · ${live ? x.aoVivo : x.noAr(hora)}: ${programa}. ${x.resumo}`;
}

export function metasHome(base) {
  // (hreflang da home PT: ver alternativasHome)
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
<link rel="alternate" hreflang="${x.lang}" href="${escHtml(`${b}${prefixo(idioma)}/c/${id}/`)}">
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
${jsonLd(ldCanal({ canal, base: b, idioma, categoria }))}
<link rel="stylesheet" href="/${css}">
</head>
<body>
<main>
<h1>${svgCategoria(canal.categoria)}${escHtml(`Canal ${canal.numero} ${canal.nome}`)}</h1>
<p>${escHtml(desc)}</p>
<p><a href="${escHtml(destino)}">${x.assistir}</a></p>
</main>
</body>
</html>
`;
}

/** Prévia da home num idioma (/es/index.html, /en/index.html): metas no idioma e redirecionamento para /?lang=<idioma>. */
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
${linksAlternativos(b)}
<link rel="icon" href="/img/icone.svg" type="image/svg+xml">
${m('og:type', 'website')}
${m('og:site_name', 'Sintoniza Play')}
${m('og:locale', x.locale)}
${m('og:title', x.home)}
${m('og:description', x.homeDesc)}
${m('og:url', `${b}${prefixo(idioma)}/`)}
${m('og:image', `${b}/img/og/${imgHome(idioma)}.jpg`)}
${m('og:image:width', '1200')}
${m('og:image:height', '630')}
${m('twitter:card', 'summary_large_image', 'name')}
${m('twitter:title', x.home, 'name')}
${m('twitter:description', x.homeDesc, 'name')}
${m('twitter:image', `${b}/img/og/${imgHome(idioma)}.jpg`, 'name')}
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
