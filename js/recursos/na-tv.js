// recurso:na-tv — botão "Na TV" na barra de controles (fora do player) com painel em linha, como o de compartilhar:
// (a) assistir na TV com o app do Sintoniza (Android TV / Google TV): QR + link do site já no modo TV;
// (b) abrir o vídeo atual no YouTube, no ponto em que está, para transmitir pelo botão do próprio YouTube.
// Não existe no modo kids (criança não sai para o YouTube) nem no modo TV (já está na TV). Nada sobre o iframe.
import { urlYouTube, segundosNoVideo, linkAbrirNaTv, matrizQr } from '../na-tv.js';
import { baseCompartilhar } from '../compartilhar-texto.js';

const SVG = 'http://www.w3.org/2000/svg';
const el = (tag, at = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); e.append(...filhos); return e; };
function svg(at, ...filhos) { const s = document.createElementNS(SVG, 'svg'); for (const [k, v] of Object.entries(at)) s.setAttribute(k, v); s.append(...filhos); return s; }
function caminho(d, at = {}) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); for (const [k, v] of Object.entries(at)) p.setAttribute(k, v); return p; }
// ícone próprio de "transmitir": tela + ondas saindo do canto
export const ICONE_TV = 'M3 8V6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5H14M3 12a7 7 0 0 1 7 7M3 15.5A3.5 3.5 0 0 1 6.5 19M3 19h.01';
const SETA = 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5';
const icone = (d) => svg({ viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, caminho(d));

/** QR como SVG (um <path>, sem innerHTML): escuro sobre claro, com margem de 4 módulos. */
export function svgQr(texto, rotulo) {
  const m = matrizQr(texto), n = m.length, q = 4;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
  const fundo = document.createElementNS(SVG, 'rect'); fundo.setAttribute('width', n + 2 * q); fundo.setAttribute('height', n + 2 * q); fundo.setAttribute('fill', '#fff');
  return svg({ viewBox: `0 0 ${n + 2 * q} ${n + 2 * q}`, role: 'img', 'aria-label': rotulo, class: 'natv-qr', 'shape-rendering': 'crispEdges' }, fundo, caminho(d, { fill: '#000' }));
}

export function montarNaTv({ t, idioma, config = {}, obter, ativo = true, barra = document.querySelector('.barra-ctrl'), antes = document.getElementById('compartilhar') }) {
  if (!barra || !ativo) return null;
  const botao = el('button', { id: 'na-tv', class: 'botao botao-icone', type: 'button', 'aria-label': t('naTv.botao'), 'aria-controls': 'natv-painel', 'aria-expanded': 'false' }, icone(ICONE_TV));
  (antes ?? barra.lastElementChild).after(botao);

  const titulo = el('h2', { id: 'natv-titulo', class: 'cmp-titulo' }, t('naTv.titulo'));
  const fechar = el('button', { type: 'button', class: 'botao botao-leve botao-icone cmp-fechar', 'aria-label': t('naTv.fechar') }, icone('M6 6l12 12M18 6L6 18'));
  const qrCaixa = el('div', { class: 'natv-qr-caixa' });
  const link = el('a', { class: 'natv-link' });
  const yt = el('a', { class: 'botao natv-yt', target: '_blank', rel: 'noopener noreferrer', href: '#' }, icone(SETA), el('span', {}, t('naTv.abrirYoutube')));
  const ytNota = el('p', { class: 'natv-nota', id: 'natv-yt-nota' }, t('naTv.youtubeNota'));
  yt.setAttribute('aria-describedby', 'natv-yt-nota');
  const painel = el('section', { id: 'natv-painel', class: 'cmp-painel natv-painel', 'aria-labelledby': 'natv-titulo', 'data-fechar-voltar': '', hidden: '' },
    el('div', { class: 'cmp-cabeca' }, titulo, fechar),
    el('div', { class: 'natv-opcoes' },
      el('section', { class: 'natv-opcao', 'aria-labelledby': 'natv-a' },
        el('h3', { id: 'natv-a' }, t('naTv.appTitulo')), el('p', {}, t('naTv.appTexto')),
        el('div', { class: 'natv-qr-linha' }, qrCaixa, el('p', { class: 'natv-nota' }, t('naTv.qrTexto'), ' ', link))),
      el('section', { class: 'natv-opcao', 'aria-labelledby': 'natv-b' },
        el('h3', { id: 'natv-b' }, t('naTv.youtubeTitulo')), el('p', {}, t('naTv.youtubeTexto')), yt, ytNota)));
  barra.append(painel);

  const atualizar = () => {
    const { canal, ponto, tempoPlayer } = obter();
    const base = baseCompartilhar(config, location.origin) ?? location.origin;
    const alvo = linkAbrirNaTv(base, canal.id, idioma);
    link.href = alvo; link.textContent = alvo.replace(/^https?:\/\//, '');
    qrCaixa.replaceChildren(svgQr(alvo, t('naTv.qrRotulo', { link: alvo })));
    const url = urlYouTube(ponto?.episodio?.videoId, segundosNoVideo({ tempoPlayer, ponto }));
    yt.hidden = ytNota.hidden = !url; if (url) yt.href = url;
  };
  const abrir = (sim) => {
    painel.hidden = !sim; barra.classList.toggle('cmp-aberta', sim); botao.setAttribute('aria-expanded', String(sim));
    if (sim) { atualizar(); fechar.focus({ preventScroll: true }); painel.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
  };
  botao.addEventListener('click', () => abrir(painel.hidden));
  fechar.addEventListener('click', () => { abrir(false); botao.focus(); });
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abrir(false); botao.focus(); } });
  yt.addEventListener('click', () => { atualizar(); }); // tempo do instante do clique
  return { abrir, botao };
}
