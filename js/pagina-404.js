// Página 404: idioma no cliente (?lang, idioma salvo, Accept-Language do navegador) e links da TV no idioma.
// Sem JS o HTML já funciona em PT. Funções puras exportadas para tests/pagina-404.test.mjs.
import { escolherIdioma, traduzir, carregarDicionario } from './i18n.js';
import { CHAVE_IDIOMA } from './grade-idioma.js';
import { proximoEspacial } from './recursos/app-tv.js'; // mesmo D-pad da TV

export const IDIOMAS_404 = ['pt-BR', 'es', 'en'];
/** Alguns canais de cada grade (ids reais; o teste confere nas grades). Nome vem junto: a página não baixa a grade. */
export const CANAIS_404 = {
  'pt-BR': ['lofi', 'ciencia', 'natureza', 'cozinha', 'kids'],
  es: ['lofi-es', 'futbol-es', 'cocina-es', 'documentales-es', 'infantil-es'],
  en: ['lofi-en', 'science-en', 'nature-en', 'documentaries-en', 'kids-en'],
};
const NOMES = {
  lofi: 'Lo-fi & Foco', ciencia: 'Ciência & Universo', natureza: 'Natureza & Relaxar', cozinha: 'Na Cozinha', kids: 'Turminha',
  'lofi-es': 'Lo-fi 24h', 'futbol-es': 'Fútbol', 'cocina-es': 'Cocina Latina', 'documentales-es': 'Documentales', 'infantil-es': 'Canciones Infantiles',
  'lofi-en': 'Lo-fi 24h', 'science-en': 'Science Explained', 'nature-en': 'Nature & Relax', 'documentaries-en': 'Wildlife Documentaries', 'kids-en': 'Nursery Rhymes',
};

export function linksDo404(idioma) {
  const i = IDIOMAS_404.includes(idioma) ? idioma : 'pt-BR';
  const q = i === 'pt-BR' ? '' : `?lang=${i}`;
  return {
    vivo: `/${q}`, guia: `/${q}#guia`,
    canais: CANAIS_404[i].map((c) => (q ? `/${q}&canal=${encodeURIComponent(c)}` : `/?canal=${encodeURIComponent(c)}`)),
    ids: CANAIS_404[i],
  };
}

if (typeof document !== 'undefined') {
  let salvo = null; try { salvo = localStorage.getItem(CHAVE_IDIOMA); } catch { /* sem storage */ }
  const idioma = escolherIdioma(location.search, navigator.languages ?? [], salvo);
  const l = linksDo404(idioma);
  document.querySelectorAll('[data-404="vivo"]').forEach((a) => { a.href = l.vivo; });
  document.querySelectorAll('[data-404="guia"]').forEach((a) => { a.href = l.guia; });
  const lista = document.querySelector('[data-404="canais"]');
  if (lista && idioma !== 'pt-BR') {
    lista.replaceChildren(...l.canais.map((href, n) => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = href; a.textContent = NOMES[l.ids[n]] ?? l.ids[n]; li.append(a); return li;
    }));
  }
  // Controle remoto/teclado: com o foco num link, as setas andam entre os links (como na TV); sem foco, rolam a página.
  const DIRECAO = { ArrowLeft: 'esquerda', ArrowRight: 'direita', ArrowUp: 'cima', ArrowDown: 'baixo' };
  document.addEventListener('keydown', (e) => {
    const dir = DIRECAO[e.key], atual = document.activeElement;
    if (!dir || e.altKey || e.ctrlKey || e.metaKey || !atual?.matches?.('a[href]')) return;
    const alvos = [...document.querySelectorAll('a[href]')].filter((a) => a !== atual && a.offsetParent !== null && !a.classList.contains('pular'));
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const i = proximoEspacial(rect(atual), alvos.map(rect), dir);
    if (i >= 0) { e.preventDefault(); alvos[i].focus(); alvos[i].scrollIntoView({ block: 'nearest' }); }
  });
  if (idioma !== 'pt-BR') {
    document.documentElement.lang = idioma;
    const [dic, reserva] = await Promise.all([carregarDicionario(idioma), carregarDicionario('pt-BR')]).catch(() => [{}, {}]);
    document.querySelectorAll('[data-i18n]').forEach((e) => { const v = traduzir(dic, e.dataset.i18n, {}, reserva); if (v && v !== e.dataset.i18n) e.textContent = v; });
    const t = traduzir(dic, 'erro404.pagina', {}, reserva); if (t && t !== 'erro404.pagina') document.title = t;
  }
}
