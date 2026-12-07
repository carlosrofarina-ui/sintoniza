// Página estática por programa (/p/<videoId>/, /es/p/<videoId>/ e /en/p/<videoId>/): título, criador, canais, miniatura do YouTube,
// botão "Assistir no canal" (abre o canal ao vivo; nenhum player embutido aqui), og:/twitter: e canonical.
// O "próximo horário" é calculado no cliente (js/programa.js) a partir da grade publicada. Função pura (tests/programa.test.mjs).
import { escHtml } from './compartilhar-paginas.mjs';

const TX = {
  'pt-BR': { lang: 'pt-BR', locale: 'pt_BR', assistir: 'Assistir no canal', por: (c) => `de ${c}`, passaEm: 'Passa em',
    proxima: 'Próxima exibição', calculando: 'Calculando o próximo horário…', semJs: 'Abra o canal para ver o que está passando agora.',
    titulo: (t) => `${t} | Sintoniza Play`, desc: (t, c, canais) => `${t}${c ? ` — de ${c}` : ''}. Na programação de ${canais} no Sintoniza Play, TV ao vivo com canais do YouTube.`,
    miniatura: (t) => `Miniatura de “${t}” no YouTube`, voltar: 'Ir para o Sintoniza Play', canal: (n, nome) => `Canal ${n} ${nome}` },
  es: { lang: 'es', locale: 'es_419', assistir: 'Ver en el canal', por: (c) => `de ${c}`, passaEm: 'Pasa en',
    proxima: 'Próxima emisión', calculando: 'Calculando el próximo horario…', semJs: 'Abre el canal para ver lo que está al aire ahora.',
    titulo: (t) => `${t} | Sintoniza Play`, desc: (t, c, canais) => `${t}${c ? ` — de ${c}` : ''}. En la programación de ${canais} en Sintoniza Play, tele en vivo con canales de YouTube.`,
    miniatura: (t) => `Miniatura de “${t}” en YouTube`, voltar: 'Ir a Sintoniza Play', canal: (n, nome) => `Canal ${n} ${nome}` },
  en: { lang: 'en', locale: 'en_US', assistir: 'Watch on the channel', por: (c) => `by ${c}`, passaEm: 'Airs on',
    proxima: 'Next airing', calculando: 'Working out the next time…', semJs: "Open the channel to see what's on now.",
    titulo: (t) => `${t} | Sintoniza Play`, desc: (t, c, canais) => `${t}${c ? ` — by ${c}` : ''}. On the ${canais} schedule at Sintoniza Play, live TV with YouTube channels.`,
    miniatura: (t) => `Thumbnail of “${t}” on YouTube`, voltar: 'Go to Sintoniza Play', canal: (n, nome) => `Channel ${n} ${nome}` },
};

export const linkCanalApp = (idioma, id) => (idioma === 'es' || idioma === 'en' ? `/?lang=${idioma}&canal=${encodeURIComponent(id)}` : `/?canal=${encodeURIComponent(id)}`);

export function paginaPrograma({ programa, canais, base, idioma = 'pt-BR', css = ['css/app.css', 'css/programa.css'], js = 'js/programa.js' }) {
  const x = TX[idioma] ?? TX['pt-BR'], b = base.replace(/\/+$/, '');
  const pre = idioma === 'es' || idioma === 'en' ? `/${idioma}` : '';
  const vid = encodeURIComponent(programa.videoId);
  const url = `${b}${pre}/p/${vid}/`;
  const img = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
  const lista = programa.canais.map((id) => canais[id]).filter(Boolean);
  const primeiro = lista[0];
  const nomesCanais = lista.map((c) => x.canal(c.numero, c.nome)).join(', ');
  const titulo = programa.titulo || programa.videoId;
  const desc = x.desc(titulo, programa.criador, nomesCanais);
  const m = (k, v, attr = 'property') => `<meta ${attr}="${k}" content="${escHtml(v)}">`;
  const canaisHtml = lista.map((c) => `<li><a href="${escHtml(linkCanalApp(idioma, c.id))}">${escHtml(x.canal(c.numero, c.nome))}</a></li>`).join('');
  return `<!DOCTYPE html>
<html lang="${x.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data: https://i.ytimg.com; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">
<title>${escHtml(x.titulo(titulo))}</title>
<meta name="description" content="${escHtml(desc)}">
<link rel="canonical" href="${escHtml(url)}">
<link rel="alternate" hreflang="${x.lang}" href="${escHtml(url)}">
<link rel="icon" href="/img/icone.svg" type="image/svg+xml">
${m('og:type', 'video.other')}
${m('og:site_name', 'Sintoniza Play')}
${m('og:locale', x.locale)}
${m('og:title', titulo)}
${m('og:description', desc)}
${m('og:url', url)}
${m('og:image', img)}
${m('og:image:width', '480')}
${m('og:image:height', '360')}
${m('og:image:alt', x.miniatura(titulo))}
${m('twitter:card', 'summary_large_image', 'name')}
${m('twitter:title', titulo, 'name')}
${m('twitter:description', desc, 'name')}
${m('twitter:image', img, 'name')}
${css.map((c) => `<link rel="stylesheet" href="/${escHtml(c)}">`).join('\n')}
<script type="module" src="/${escHtml(js)}"></script>
</head>
<body class="pagina-programa">
<header class="prog-topo"><a class="prog-marca" href="${idioma === 'es' || idioma === 'en' ? `/?lang=${idioma}` : '/'}">${escHtml(x.voltar)}</a></header>
<main class="prog" id="programa" data-video="${escHtml(programa.videoId)}" data-canais="${escHtml(programa.canais.join(' '))}" data-idioma="${x.lang}">
<figure class="prog-capa"><img src="${escHtml(img)}" width="480" height="360" alt="${escHtml(x.miniatura(titulo))}" decoding="async"></figure>
<div class="prog-ficha">
<h1 class="prog-titulo">${escHtml(titulo)}</h1>
${programa.criador ? `<p class="prog-criador">${escHtml(x.por(programa.criador))}</p>` : ''}
<p class="prog-quando" id="prog-quando" aria-live="polite"><span class="prog-rotulo">${escHtml(x.proxima)}</span> <span id="prog-quando-txt">${escHtml(x.semJs)}</span></p>
${primeiro ? `<p><a class="botao botao-forte prog-assistir" id="prog-assistir" href="${escHtml(linkCanalApp(idioma, primeiro.id))}">${escHtml(x.assistir)}</a></p>` : ''}
<h2 class="prog-sub">${escHtml(x.passaEm)}</h2>
<ul class="prog-canais">${canaisHtml}</ul>
</div>
</main>
</body>
</html>
`;
}
