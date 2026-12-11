// Ícones de categoria do Sintoniza Play: desenho próprio, grade 24×24, traço único de 1,75 com pontas e cantos
// redondos (o mesmo da estrela de favorito do guia), sem preenchimento; a cor vem de currentColor (--cat no CSS).
// Sempre decorativos: o nome da categoria está escrito ao lado, então o SVG leva aria-hidden e focusable=false.
// Funções puras: svgIcone() cria o elemento (navegador, sem innerHTML), svgCategoria() devolve a string (páginas
// estáticas /c/<id>/, geradas em Node). Testes: tests/icones.test.mjs.

/** Formas por categoria: [tag, atributos]. Só path/circle/rect/line; coordenadas dentro do 24×24. */
export const ICONES = {
  // balão com cordão (infantil)
  kids: [['path', { d: 'M12 3a5.5 5.5 0 0 1 5.5 5.5c0 3.6-3 6.6-5.5 7.3-2.5-.7-5.5-3.7-5.5-7.3A5.5 5.5 0 0 1 12 3z' }], ['path', { d: 'M11 17.8h2l-1-2z' }], ['path', { d: 'M12 17.8c-1.2 1.2 1.2 2 0 3.2' }]],
  // chaves de código
  tech: [['path', { d: 'M8 7.5L3.5 12 8 16.5' }], ['path', { d: 'M16 7.5l4.5 4.5-4.5 4.5' }], ['path', { d: 'M13.5 5.5l-3 13' }]],
  // frasco de laboratório
  ciencia: [['path', { d: 'M9 3h6' }], ['path', { d: 'M10 3v6.2L5 18a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-8.8V3' }], ['path', { d: 'M7.2 15h9.6' }]],
  // colcheias
  musica: [['path', { d: 'M9 17.5V5.5l11-2v12' }], ['circle', { cx: 6.5, cy: 17.5, r: 2.5 }], ['circle', { cx: 17.5, cy: 15.5, r: 2.5 }], ['path', { d: 'M9 9.5l11-2' }]],
  // panela com vapor
  culinaria: [['path', { d: 'M4 11h16' }], ['path', { d: 'M5 11v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6' }], ['path', { d: 'M2.5 11H4M20 11h1.5' }], ['path', { d: 'M9.5 3.5c-1 1.2 1 2.3 0 3.5M14.5 3.5c-1 1.2 1 2.3 0 3.5' }]],
  // chama de lareira (vídeos de ambiente)
  ambiente: [['path', { d: 'M12 3c.8 3 5 5.2 5 10a5 5 0 0 1-10 0c0-2.4 1.3-4 2.4-5 .4 1.8 1.3 2.8 2.4 3 0-2.7-.9-5.2.2-8z' }], ['path', { d: 'M10.5 18.5a1.8 1.8 0 0 0 3 0' }]],
  // controle de videogame
  games: [['path', { d: 'M7 8h10a4.5 4.5 0 0 1 4.5 4.5v1A3.2 3.2 0 0 1 16 15.6L14.6 14H9.4L8 15.6a3.2 3.2 0 0 1-5.5-2.1v-1A4.5 4.5 0 0 1 7 8z' }], ['path', { d: 'M7.5 10.5v3M6 12h3' }], ['path', { d: 'M15.5 11h.01M17.5 13h.01' }]],
  // bola
  esportes: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 8l3.3 2.4-1.3 3.9h-4l-1.3-3.9z' }], ['path', { d: 'M12 3v5M15.3 10.4l5-1.6M14 14.3l3 4.1M10 14.3l-3 4.1M8.7 10.4l-5-1.6' }]],
  // bússola
  viagem: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M15.5 8.5l-2 5-5 2 2-5z' }]],
  // coração (bem-estar)
  bemestar: [['path', { d: 'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z' }], ['path', { d: 'M8 12h2l1-2 2 4 1-2h2' }]],
  // folha
  natureza: [['path', { d: 'M5 19.5C5 10.5 10.5 4.5 20 4.5c0 9.5-6 15-15 15z' }], ['path', { d: 'M5 19.5l8.5-8.5' }]],
  // montanha com pico (esportes radicais)
  radicais: [['path', { d: 'M2.5 20l6.5-11 4 6.5 2.5-3.5 6 8z' }], ['path', { d: 'M7.4 11.8l1.6 1.4 1.6-1.4' }], ['path', { d: 'M18 4.5l1.5-1.5M20 7l1.8-.5' }]],
  // capelo (aulas)
  aulas: [['path', { d: 'M2.5 9.5L12 5l9.5 4.5L12 14z' }], ['path', { d: 'M6.5 11.5v4.3c2.8 2.3 8.2 2.3 11 0v-4.3' }], ['path', { d: 'M21.5 9.5v5' }]],
  // TV (categoria desconhecida)
  tv: [['rect', { x: 3, y: 7, width: 18, height: 13, rx: 2.5 }], ['path', { d: 'M8.5 3l3.5 4 3.5-4' }]],
};
export const CATEGORIAS_ICONE = Object.keys(ICONES);
const formas = (cat) => ICONES[cat] ?? ICONES.tv;
const ATRIBUTOS = { class: 'icone-cat', viewBox: '0 0 24 24', width: '20', height: '20', 'aria-hidden': 'true', focusable: 'false',
  fill: 'none', stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

/** String SVG (páginas geradas). Valores vêm só de ICONES (constantes), nada do usuário. */
export function svgCategoria(cat) {
  const a = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');
  return `<svg ${a(ATRIBUTOS)}>${formas(cat).map(([tag, at]) => `<${tag} ${a(at)}/>`).join('')}</svg>`;
}

/** Elemento SVG (navegador), sem innerHTML. */
export function svgIcone(cat, doc = document) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries(ATRIBUTOS)) svg.setAttribute(k, v);
  for (const [tag, at] of formas(cat)) {
    const e = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
    svg.append(e);
  }
  return svg;
}
