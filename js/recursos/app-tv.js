// recurso:app-tv — adaptação do site ao app Android (Capacitor) e à Android TV (10-foot UI).
// - html.app-nativo quando o Capacitor está presente (no navegador: nada muda).
// - html.modo-tv com ?tv=1 ou (pointer: coarse) and (min-width: 960px) sem toque; ?tv=0 desliga.
// - Navegação espacial por D-pad (setas) só no modo TV; OK = Enter (nativo dos botões); Voltar = fechar/voltar ao player.
// - Barra de status com a cor do tema (meta theme-color + @capacitor/status-bar se existir; no-op no navegador).
// Nada é colocado sobre o iframe do YouTube: o anel de foco do player é o outline da .moldura (fora da caixa).
// As classes também são aplicadas antes da pintura em js/tema-inicial.js (mesma regra de detectarTV).

export const MQ_TV = '(pointer: coarse) and (min-width: 960px)';
export const COR_TEMA = { escuro: '#050B1F', claro: '#EEF3FA' };
const SETAS = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita' };
const VOLTAR = new Set(['Escape', 'GoBack', 'BrowserBack', 'Backspace']);

/** Capacitor nativo? (no navegador, window.Capacitor não existe ou isNativePlatform() é false) */
export function detectarNativo(w = globalThis) {
  try { return !!w?.Capacitor?.isNativePlatform?.(); } catch { return false; }
}

/** Layout TV: ?tv=1 força, ?tv=0 desliga; senão ponteiro grosso + tela larga + sem toque. */
export function detectarTV({ search = '', casa = () => false, toques = 0 } = {}) {
  const p = new URLSearchParams(search).get('tv');
  if (p === '1') return true;
  if (p === '0') return false;
  return casa(MQ_TV) && !toques;
}

export const corDoTema = (escuro) => (escuro ? COR_TEMA.escuro : COR_TEMA.claro);

/**
 * Escolhe o próximo alvo de foco na direção dada. rects: {x,y,w,h} (origem e candidatos).
 * Só considera candidatos cujo centro está à frente da origem; os alinhados (mesma linha/coluna) vencem
 * sempre; entre eles, o mais próximo borda a borda. Sem alinhados, distância + 2x o vão cruzado.
 * @returns índice em candidatos, ou -1.
 */
export function proximoEspacial(origem, candidatos, direcao) {
  const c = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const o = c(origem);
  const horiz = direcao === 'esquerda' || direcao === 'direita';
  const sinal = direcao === 'direita' || direcao === 'baixo' ? 1 : -1;
  let melhor = -1, nota = Infinity;
  candidatos.forEach((r, i) => {
    const k = c(r);
    if ((horiz ? k.x - o.x : k.y - o.y) * sinal <= 1) return; // centro tem de estar à frente
    // distância borda a borda no eixo principal (elementos largos/altos não ficam "longe" por causa do centro)
    const borda = Math.max(0, horiz
      ? (sinal > 0 ? r.x - (origem.x + origem.w) : origem.x - (r.x + r.w))
      : (sinal > 0 ? r.y - (origem.y + origem.h) : origem.y - (r.y + r.h)));
    // vão no eixo cruzado: 0 = mesma linha/coluna
    const [a0, a1, b0, b1] = horiz ? [origem.y, origem.y + origem.h, r.y, r.y + r.h] : [origem.x, origem.x + origem.w, r.x, r.x + r.w];
    const vao = Math.max(0, Math.max(a0, b0) - Math.min(a1, b1));
    // quem está alinhado sempre vence quem está na diagonal; empate pelo desvio dos centros
    const n = (vao > 0 ? 1e6 : 0) + borda + 2 * vao + 0.001 * Math.abs(horiz ? k.y - o.y : k.x - o.x);
    if (n < nota) { nota = n; melhor = i; }
  });
  return melhor;
}

const FOCAVEIS = 'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
const emCampo = (e) => !!e?.closest?.('input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]');

function candidatosVisiveis(raiz, atual) {
  const dialogo = raiz.querySelector('dialog[open]');
  const escopo = dialogo ?? raiz;
  return [...escopo.querySelectorAll(FOCAVEIS)].filter((e) => {
    if (e === atual || e.closest('[inert], [hidden]')) return false;
    if (e.closest('.sr') || e.classList.contains('pular')) return false;
    if (e.closest('.grade') && e.tabIndex !== 0) return false; // EPG: só a célula do roving tabindex
    if (e.closest('.tela-video')) return false; // nunca o iframe
    if (e.checkVisibility && !e.checkVisibility({ visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

/** O EPG consome as setas até nas bordas; ali o D-pad sai do guia (↑ na 1ª linha, ↓ na última, ← na coluna de canais). */
export function naBordaDoGuia(cel, dir) {
  const linha = +cel.dataset.linha, ultima = Number(cel.closest('.grade').style.getPropertyValue('--linhas')) - 1; // linhas virtualizadas: total vem do EPG
  if (dir === 'cima') return linha === 0;
  if (dir === 'baixo') return linha >= ultima;
  if (dir === 'esquerda') return cel.dataset.col === 'canal';
  return false;
}

const rectDoc = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };

/** Move o foco na direção; devolve o elemento focado ou null. */
export function moverFoco(direcao, doc = document, { entrarNoGuia } = {}) {
  const atual = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
  const lista = candidatosVisiveis(doc, atual);
  if (!lista.length) return null;
  let alvo;
  if (!atual) alvo = doc.querySelector('.moldura[tabindex]') ?? lista[0];
  else {
    // para os lados, o contêiner do foco atual (ex.: a moldura em volta do CH±) não é vizinho
    const viz = direcao === 'esquerda' || direcao === 'direita' ? lista.filter((e) => !e.contains(atual)) : lista;
    const i = proximoEspacial(rectDoc(atual), viz.map(rectDoc), direcao); alvo = i < 0 ? null : viz[i];
  }
  if (!alvo) return null;
  // vindo de fora, o guia recebe o foco no canal sintonizado (não na última célula visitada)
  if (alvo.closest('.grade') && !atual?.closest?.('.grade') && entrarNoGuia?.()) {
    doc.activeElement?.closest?.('.grade')?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    return doc.activeElement;
  }
  alvo.focus({ preventScroll: true, focusVisible: true });
  if (!alvo.closest('.grade')) alvo.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  return alvo;
}

function aplicarCorTema(doc, nativo) {
  const raiz = doc.documentElement;
  const escuro = (raiz.dataset.tema ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro')) === 'escuro';
  const cor = corDoTema(escuro);
  for (const m of doc.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', cor);
  if (!nativo) return cor;
  // @capacitor/status-bar (W2 instala o plugin); sem ele, nada acontece. Style.Dark = texto claro.
  const sb = globalThis.Capacitor?.Plugins?.StatusBar;
  try { sb?.setBackgroundColor?.({ color: cor })?.catch?.(() => {}); sb?.setStyle?.({ style: escuro ? 'DARK' : 'LIGHT' })?.catch?.(() => {}); } catch { /* plugin ausente */ }
  return cor;
}

/**
 * Monta o recurso. passo(delta) troca de canal; zappingAtivo diz se o zapping já trata ↑/↓ no player.
 */
export function montarAppTV({ passo, t, zappingAtivo = false, entrarNoGuia, doc = document, w = window }) {
  const raiz = doc.documentElement;
  const nativo = detectarNativo(w);
  const tv = detectarTV({ search: w.location.search, casa: (q) => w.matchMedia(q).matches, toques: w.navigator.maxTouchPoints });
  raiz.classList.toggle('app-nativo', nativo);
  raiz.classList.toggle('modo-tv', tv);

  aplicarCorTema(doc, nativo);
  new MutationObserver(() => aplicarCorTema(doc, nativo)).observe(raiz, { attributes: true, attributeFilter: ['data-tema'] });
  w.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => aplicarCorTema(doc, nativo));

  const moldura = doc.querySelector('.moldura');
  if (!tv || !moldura) return { tv, nativo };

  // O player é um alvo de foco (no kids o zapping não monta e não faz isso).
  if (moldura.tabIndex < 0) { moldura.tabIndex = 0; moldura.setAttribute('role', 'group'); moldura.setAttribute('aria-label', t('appTv.areaPlayer')); }

  // Captura: decide antes do zapping (que troca canal com ↑/↓ em qualquer ponto de #player-area).
  w.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const alvo = e.target;
    if (VOLTAR.has(e.key)) {
      if (e.key === 'Backspace' && emCampo(alvo)) return;
      // busca: Esc primeiro fecha a lista / limpa / recolhe o campo (o combobox trata); só depois volta ao player
      if (e.key === 'Escape' && alvo?.matches?.('input[type="search"]') && (alvo.value || alvo.closest('.busca.aberta'))) return;
      if (doc.querySelector('dialog[open]')) return; // o <dialog> fecha sozinho com Esc
      if (doc.body.classList.contains('em-cinema')) { // modo cinema: Voltar sai dele (Esc já é tratado pelo cinema)
        if (e.key !== 'Escape') { e.preventDefault(); doc.getElementById('cinema')?.click(); }
        return;
      }
      e.preventDefault();
      if (doc.fullscreenElement) { doc.exitFullscreen?.().catch?.(() => {}); return; }
      // Painéis abertos fecham antes de sair (ordem: painel de foco, detalhe do guia, <details>).
      const painelFoco = doc.getElementById('rec-foco');
      if (painelFoco && !painelFoco.hidden) {
        if (e.key === 'Escape' && painelFoco.contains(alvo)) return; // o painel trata o próprio Esc (bolha)
        painelFoco.querySelector('.rec-fechar')?.click(); return;
      }
      const painel = doc.querySelector('[data-fechar-voltar]:not([hidden])'); // ex.: painel de compartilhar
      if (painel) { painel.querySelector('[data-fechar]')?.click(); return; }
      const detalhe = doc.getElementById('guia-detalhe');
      if (detalhe?.childElementCount && (detalhe.contains(alvo) || alvo?.closest?.('.grade'))) {
        detalhe.replaceChildren();
        const origem = detalhe.dataset.voltarPara && doc.getElementById(detalhe.dataset.voltarPara); // ex.: aberto pela busca
        const celula = origem || doc.querySelector('.grade [tabindex="0"]'); // linha pode ter saído da virtualização
        if (celula) celula.focus({ preventScroll: true, focusVisible: true }); else entrarNoGuia?.();
        return;
      }
      const aberto = alvo?.closest?.('details[open]');
      if (aberto) { aberto.open = false; aberto.querySelector('summary')?.focus(); return; }
      if (alvo !== moldura) { moldura.focus({ preventScroll: true, focusVisible: true }); moldura.scrollIntoView({ block: 'center', behavior: 'instant' }); }
      return;
    }
    const dir = SETAS[e.key];
    if (!dir || emCampo(alvo)) return;
    if (alvo === moldura && (dir === 'cima' || dir === 'baixo')) {
      if (!zappingAtivo) { e.preventDefault(); passo(dir === 'cima' ? 1 : -1); }
      return; // zapping trata (com OSD)
    }
    if (alvo === moldura) { // ←/→ no player: CH− / CH+ da faixa (colados ao vídeo, nas pontas)
      const ch = doc.getElementById(dir === 'esquerda' ? 'ch-menos' : 'ch-mais');
      if (ch && !ch.closest('[inert], [hidden]') && ch.getClientRects().length) { e.preventDefault(); ch.focus({ focusVisible: true }); return; }
    }
    if (alvo?.closest?.('.grade') && !naBordaDoGuia(alvo, dir)) return; // o EPG trata (roving tabindex)
    e.preventDefault(); e.stopPropagation();
    moverFoco(dir, doc, { entrarNoGuia });
  }, true);

  // Campo de busca (input type=search): ↑/↓ que o combobox não usou e ←/→ nas pontas do texto saem do campo.
  doc.addEventListener('keydown', (e) => {
    const dir = SETAS[e.key], alvo = e.target;
    if (!dir || e.defaultPrevented || !alvo?.matches?.('input[type="search"]')) return;
    if (dir === 'esquerda' && alvo.selectionStart !== 0) return;
    if (dir === 'direita' && alvo.selectionEnd !== alvo.value.length) return;
    e.preventDefault();
    moverFoco(dir, doc, { entrarNoGuia });
  });

  // Começa no player, como uma TV ligada.
  if (!doc.activeElement || doc.activeElement === doc.body) moldura.focus({ preventScroll: true, focusVisible: true });
  return { tv, nativo };
}
