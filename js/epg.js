// Guia de programação em grade de horários (EPG). Renderiza só a janela visível (tempo × canais).
import { svgIcone } from './icones.js';
import { eh14, seloIdade } from './classificacao.js';
import { programacao, emLive } from './agenda.js';
import { MEIA_HORA, marcas, posicao, estadoBloco, progresso, diasGuia, faixaVisivel, blocoNoTempo } from './grade-tempo.js';

const MIN = 60_000;
const FOLGA_MS = 60 * MIN; // renderiza 1 h além das bordas visíveis
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const movimentoReduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('conforto');

export class GuiaGrade {
  /**
   * @param {HTMLElement} raiz  contêiner da grade (#guia-corpo)
   * @param {object} o  { epocaMs, idioma, t, favs, aoSintonizar(id), aoFavoritar(id), aoDetalhe(texto), agora? }
   */
  constructor(raiz, o) {
    Object.assign(this, { raiz, ...o });
    this.agora = o.agora ?? (() => Date.now());
    this.canais = []; this.atualId = null; this.dia = 0;
    this.foco = { linha: 0, t: null }; // t = null → coluna de canais
    this.horaFmt = new Intl.DateTimeFormat(this.idioma, { hour: '2-digit', minute: '2-digit' });
    this.#montar();
  }

  get pxPorMin() { return parseFloat(getComputedStyle(this.grade).getPropertyValue('--px-min')) || 4; }
  get alturaLinha() { return parseFloat(getComputedStyle(this.grade).getPropertyValue('--linha')) || 64; }
  get largCanais() { return this.colCanais.getBoundingClientRect().width || 0; }
  get dias() { return diasGuia(this.agora(), this.idioma, this.t('guia.hoje'), 3, this.centralizarAgora ? 3 * 3600_000 : 0); } // recurso:app-tv
  get diaAtual() { return this.dias[this.dia]; }

  #montar() {
    this.rolagem = el('div', 'grade-rolagem');
    this.grade = el('div', 'grade');
    this.grade.setAttribute('role', 'grid');
    this.grade.setAttribute('aria-label', this.t('guia.grade'));
    this.grade.setAttribute('aria-describedby', 'guia-dica');
    this.regua = el('div', 'regua'); this.regua.setAttribute('aria-hidden', 'true');
    this.colCanais = el('div', 'regua-canto');
    this.marcasEl = el('div', 'regua-marcas');
    this.regua.append(this.colCanais, this.marcasEl);
    this.agulha = el('div', 'agulha'); this.agulha.setAttribute('aria-hidden', 'true');
    this.agulha.append(el('span', 'agulha-rotulo', this.t('guia.agoraLinha')));
    this.linhas = el('div', 'linhas'); this.linhas.setAttribute('role', 'rowgroup');
    this.grade.append(this.regua, this.linhas, this.agulha);
    this.rolagem.append(this.grade);
    this.raiz.replaceChildren(this.rolagem);
    let pedido = 0;
    this.rolagem.addEventListener('scroll', () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; this.#talvezRender(); }); }, { passive: true });
    this.grade.addEventListener('keydown', (e) => this.#tecla(e));
    this.grade.addEventListener('click', (e) => this.#clique(e));
    new ResizeObserver(() => this.render(true)).observe(this.rolagem);
  }

  definirCanais(canais) { this.canais = canais; this.foco.linha = Math.min(this.foco.linha, Math.max(0, canais.length - 1)); this.render(true); }
  definirAtual(id) { this.atualId = id; this.render(true); }
  /** Foca a célula do canal `id` (coluna de canais), rolando até ela; devolve se achou. recurso:app-tv (D-pad entra no canal atual). */
  focarCanal(id) {
    const linha = this.canais.findIndex((c) => c.id === id);
    if (linha < 0) return false;
    this.#mover(linha, null);
    return true;
  }

  /** Vai para um dia (0 = hoje) e posiciona no instante `ms` (ou no início do dia). */
  irPara(dia, ms = null, suave = false) {
    this.dia = dia;
    const d = this.diaAtual;
    const alvo = ms ?? d.inicioMs;
    this.render(true);
    const vis = this.rolagem.clientWidth - this.largCanais;
    const recuo = this.centralizarAgora ? vis / 2 : Math.min(30 * this.pxPorMin, this.rolagem.clientWidth * 0.15); // recurso:app-tv: TV centraliza
    let x = ((alvo - d.inicioMs) / MIN) * this.pxPorMin - recuo;
    // fora da TV: a borda esquerda cai numa marca de 30 min, para a régua nunca começar com a hora cortada ("00")
    if (!this.centralizarAgora) x = Math.floor(x / (30 * this.pxPorMin)) * 30 * this.pxPorMin;
    this.rolagem.scrollTo({ left: Math.max(0, x), behavior: suave && !movimentoReduzido() ? 'smooth' : 'auto' });
    this.render(true);
  }
  agoraJa() { this.irPara(0, this.agora(), true); }
  deslocar(min) {
    this.rolagem.scrollBy({ left: min * this.pxPorMin, behavior: movimentoReduzido() ? 'auto' : 'smooth' });
  }

  /** Tempo [de, ate) atualmente visível, sem folga. */
  #visivel() {
    const d = this.diaAtual, px = this.pxPorMin;
    const de = d.inicioMs + (this.rolagem.scrollLeft / px) * MIN;
    const ate = de + (Math.max(0, this.rolagem.clientWidth - this.largCanais) / px) * MIN;
    return { de, ate };
  }

  #talvezRender() {
    const { de } = this.#visivel();
    const chave = `${Math.floor(de / MEIA_HORA)}:${faixaVisivel(this.rolagem.scrollTop, this.rolagem.clientHeight, this.alturaLinha, this.canais.length).de}`;
    if (chave !== this.chave) this.render();
  }

  render(forcar = false) {
    if (!this.canais.length && !forcar) return;
    const d = this.diaAtual, px = this.pxPorMin, agora = this.agora();
    this.pxRender = px; // tique() reusa: ler --px-min logo após trocar as linhas forçava um recálculo de estilo inteiro (TBT)
    this.grade.style.setProperty('--larg', `${((d.fimMs - d.inicioMs) / MIN) * px}px`);
    this.grade.style.setProperty('--linhas', String(this.canais.length));
    this.grade.setAttribute('aria-rowcount', String(this.canais.length));
    const vis = this.#visivel();
    const de = Math.max(d.inicioMs, vis.de - FOLGA_MS), ate = Math.min(d.fimMs, vis.ate + FOLGA_MS);
    const { de: l0, ate: l1 } = faixaVisivel(this.rolagem.scrollTop, this.rolagem.clientHeight || 600, this.alturaLinha, this.canais.length);
    this.chave = `${Math.floor(vis.de / MEIA_HORA)}:${l0}`;
    const focoDentro = this.grade.contains(document.activeElement);

    // Régua: marcas de 30 min
    const frag = document.createDocumentFragment();
    for (const m of marcas(de, ate)) {
      const s = el('span', 'tique' + (new Date(m).getMinutes() ? ' meia' : ''), this.horaFmt.format(m));
      s.style.setProperty('--x', `${((m - d.inicioMs) / MIN) * px}px`);
      frag.append(s);
    }
    this.marcasEl.replaceChildren(frag);

    // Linhas visíveis
    this.fimAtualMin = Infinity;
    const linhas = document.createDocumentFragment();
    for (let i = l0; i < l1; i++) linhas.append(this.#linha(this.canais[i], i, de, ate, agora, px)); // px já lido: getComputedStyle por linha forçava recálculo de estilo (TBT)
    this.linhas.replaceChildren(linhas);
    if (!this.canais.length) this.linhas.append(el('p', 'guia-vazio', this.t('guia.semFavoritos')));
    this.#rovingTab(focoDentro);
    this.tique();
  }

  #linha(c, i, de, ate, agora, px = this.pxPorMin) {
    const d = this.diaAtual;
    const row = el('div', 'linha' + (c.id === this.atualId ? ' atual' : ''));
    row.setAttribute('role', 'row'); row.setAttribute('aria-rowindex', String(i + 1));
    row.style.setProperty('--y', String(i));
    row.dataset.linha = String(i);

    const cab = el('div', 'canal');
    cab.setAttribute('role', 'rowheader'); cab.tabIndex = -1;
    cab.dataset.linha = String(i); cab.dataset.col = 'canal';
    const fav = this.favs.tem(c.id);
    const idiomaTxt = c.idioma ? this.t(`guia.idioma.${c.idioma}`) : '';
    cab.setAttribute('aria-label', this.t('guia.canalRotulo', { numero: c.numero, nome: c.nome, categoria: this.t(`categorias.${c.categoria}`), idioma: idiomaTxt ? `, ${idiomaTxt}` : '' })
      + (eh14(c) ? `, ${this.t('classificacao.rotulo14')}` : '') + (emLive(c) ? `, ${this.t('guia.aoVivo24')}` : '') + (fav ? `, ${this.t('guia.favorito')}` : '') + (c.id === this.atualId ? `, ${this.t('guia.sintonizado')}` : ''));
    cab.setAttribute('aria-keyshortcuts', 'F');
    const estrela = el('button', 'estrela'); estrela.type = 'button'; estrela.tabIndex = -1;
    estrela.dataset.fav = c.id;
    estrela.setAttribute('aria-pressed', String(fav));
    estrela.setAttribute('aria-label', this.t(fav ? 'player.desfavoritar' : 'player.favoritar', { canal: c.nome }));
    estrela.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
    const info = el('span', 'canal-info'); info.setAttribute('aria-hidden', 'true');
    const l1 = el('span', 'canal-l1'); l1.append(el('span', 'numero', String(c.numero)), el('span', 'canal-nome', c.nome));
    const l2 = el('span', 'canal-l2');
    if (c.idioma) l2.append(el('span', 'selo-idioma', c.idioma.toUpperCase()));
    const cat = el('span', 'canal-cat', this.t(`categorias.${c.categoria}`)); cat.dataset.cat = c.categoria; cat.prepend(svgIcone(c.categoria));
    l2.append(cat);
    if (eh14(c)) l2.append(seloIdade(this.t));
    if (emLive(c)) { const s = el('span', 'selo-24h', '24h'); s.title = this.t('guia.aoVivo24'); l2.append(s); }
    info.append(l1, l2);
    cab.append(info, estrela);

    const faixa = el('div', 'faixa');
    for (const b of this.#prog(c, de, ate)) {
      const pos = posicao(b, d.inicioMs, d.fimMs, px);
      if (!pos) continue;
      const est = estadoBloco(b, agora);
      const cel = el('div', `bloco ${est}${b.live ? ' live' : ''}${pos.w < 44 ? ' estreito' : ''}`);
      cel.setAttribute('role', 'gridcell'); cel.tabIndex = -1;
      cel.dataset.linha = String(i); cel.dataset.col = String(b.inicio); cel.dataset.fim = String(b.fim);
      cel.style.setProperty('--x', `${pos.x}px`); cel.style.setProperty('--w', `${pos.w}px`);
      const ini = this.horaFmt.format(b.inicio), fim = this.horaFmt.format(b.fim);
      cel.title = `${ini}–${fim}  ${b.episodio.titulo}`;
      if (est === 'atual') {
        cel.dataset.inicio = String(b.inicio);
        this.fimAtualMin = Math.min(this.fimAtualMin, b.fim);
        cel.append(el('span', 'bloco-barra'));
      }
      const tx = el('span', 'bloco-texto');
      tx.append(el('span', 'bloco-hora', b.live ? this.t('guia.aoVivo24') : ini), el('span', 'bloco-titulo', b.episodio.titulo),
        el('span', 'sr', ` ${this.t('guia.blocoRotulo', { fim, criador: b.episodio.canal, estado: this.t(`guia.estado.${est}`) })}`));
      cel.append(tx);
      faixa.append(cel);
    }
    row.append(cab, faixa);
    return row;
  }

  /** Atualiza só a agulha "agora" e as barras de progresso (transform/custom props: sem reflow de layout). */
  tique() {
    const agora = this.agora(), d = this.diaAtual;
    if (agora >= this.fimAtualMin) { this.render(); return; }
    const hoje = agora >= d.inicioMs && agora < d.fimMs;
    this.agulha.hidden = !hoje;
    if (hoje) this.agulha.style.setProperty('--x', `${((agora - d.inicioMs) / MIN) * (this.pxRender ?? this.pxPorMin)}px`);
    for (const c of this.linhas.querySelectorAll('.bloco.atual')) {
      c.style.setProperty('--p', String(progresso({ inicio: +c.dataset.col, fim: +c.dataset.fim }, agora)));
    }
  }

  // ---------- teclado (roving tabindex) ----------
  #alvoFoco() {
    const { linha, t } = this.foco;
    return this.linhas.querySelector(t == null ? `.canal[data-linha="${linha}"]` : `.bloco[data-linha="${linha}"][data-col="${t}"]`);
  }

  #rovingTab(focar) {
    this.grade.querySelectorAll('[tabindex="0"]').forEach((e) => { e.tabIndex = -1; });
    let alvo = this.#alvoFoco();
    if (!alvo && !focar) alvo = this.linhas.querySelector('.canal');
    if (alvo) { alvo.tabIndex = 0; if (focar) alvo.focus({ preventScroll: true }); }
  }

  /** Programação com instantes inteiros alinhados à época (chaves estáveis entre renderizações). */
  #prog(c, de, ate) {
    const de1 = this.epocaMs + Math.floor((de - this.epocaMs) / 1000) * 1000;
    return programacao(c, this.epocaMs, de1, ate);
  }

  #blocosDia(linha) {
    const d = this.diaAtual;
    return this.#prog(this.canais[linha], d.inicioMs, d.fimMs);
  }

  #mover(linha, t) {
    this.foco = { linha, t };
    const px = this.pxPorMin, d = this.diaAtual;
    if (t != null) { // garante que o início visível do bloco esteja na tela
      const x = ((Math.max(t, d.inicioMs) - d.inicioMs) / MIN) * px;
      const vis = this.rolagem.clientWidth - this.largCanais;
      if (x < this.rolagem.scrollLeft || x > this.rolagem.scrollLeft + vis - 80) this.rolagem.scrollLeft = Math.max(0, x - 40);
    }
    const y = linha * this.alturaLinha, topo = this.regua.offsetHeight;
    if (y < this.rolagem.scrollTop) this.rolagem.scrollTop = y;
    else if (y + this.alturaLinha + topo > this.rolagem.scrollTop + this.rolagem.clientHeight) this.rolagem.scrollTop = y + this.alturaLinha + topo - this.rolagem.clientHeight;
    this.render(true);
    const alvo = this.#alvoFoco();
    if (alvo) { this.grade.querySelectorAll('[tabindex="0"]').forEach((e) => { e.tabIndex = -1; }); alvo.tabIndex = 0; alvo.focus({ preventScroll: true }); }
  }

  #tecla(e) {
    const cel = e.target.closest('[data-linha]');
    if (!cel || e.altKey || e.ctrlKey || e.metaKey) return;
    const linha = +cel.dataset.linha, t = cel.dataset.col === 'canal' ? null : +cel.dataset.col;
    const n = this.canais.length;
    const refT = () => (t ?? Math.max(this.#visivel().de, Math.min(this.agora(), this.#visivel().ate)));
    const naLinha = (l, ms) => { const bs = this.#blocosDia(l); const k = blocoNoTempo(bs, ms); return k < 0 ? null : bs[k].inicio; };
    let ok = true;
    switch (e.key) {
      case 'ArrowRight': {
        if (t == null) { this.#mover(linha, naLinha(linha, refT())); break; }
        const bs = this.#blocosDia(linha); const k = bs.findIndex((b) => b.inicio === t);
        if (k >= 0 && k < bs.length - 1) this.#mover(linha, bs[k + 1].inicio);
        break;
      }
      case 'ArrowLeft': {
        if (t == null) break;
        const bs = this.#blocosDia(linha); const k = bs.findIndex((b) => b.inicio === t);
        this.#mover(linha, k > 0 ? bs[k - 1].inicio : null);
        break;
      }
      case 'ArrowDown': if (linha < n - 1) this.#mover(linha + 1, t == null ? null : naLinha(linha + 1, Math.max(t, this.diaAtual.inicioMs))); break;
      case 'ArrowUp': if (linha > 0) this.#mover(linha - 1, t == null ? null : naLinha(linha - 1, Math.max(t, this.diaAtual.inicioMs))); break;
      case 'Home': this.#mover(e.ctrlKey ? 0 : linha, null); break;
      case 'End': { const bs = this.#blocosDia(linha); if (bs.length) this.#mover(linha, bs[bs.length - 1].inicio); break; }
      case 'Enter': case ' ': this.#ativar(cel); break;
      case 'f': case 'F': if (t == null) this.aoFavoritar(this.canais[linha].id); else ok = false; break;
      default: ok = false;
    }
    if (ok) { e.preventDefault(); e.stopPropagation(); }
  }

  #clique(e) {
    const est = e.target.closest('.estrela');
    if (est) { this.aoFavoritar(est.dataset.fav); return; }
    const cel = e.target.closest('[data-linha]');
    if (!cel) return;
    this.foco = { linha: +cel.dataset.linha, t: cel.dataset.col === 'canal' ? null : +cel.dataset.col };
    this.#rovingTab(true);
    this.#ativar(cel);
  }

  #ativar(cel) {
    const c = this.canais[+cel.dataset.linha];
    if (cel.dataset.col === 'canal') { this.aoSintonizar(c.id); return; }
    const b = { inicio: +cel.dataset.col, fim: +cel.dataset.fim };
    if (estadoBloco(b, this.agora()) === 'atual') { this.aoSintonizar(c.id); return; }
    const ep = this.#blocosDia(+cel.dataset.linha).find((x) => x.inicio === b.inicio)?.episodio;
    const dia = new Intl.DateTimeFormat(this.idioma, { weekday: 'long', day: 'numeric', month: 'long' }).format(b.inicio);
    this.aoDetalhe({
      canal: `${c.numero} ${c.nome}`, quando: this.t('guia.detalheQuando', { dia, inicio: this.horaFmt.format(b.inicio), fim: this.horaFmt.format(b.fim) }),
      titulo: ep?.titulo ?? '', criador: ep ? this.t('player.por', { criador: ep.canal }) : '',
      futuro: b.inicio > this.agora(), canalId: c.id, inicio: b.inicio, // recurso:lembretes
      videoId: ep && !ep.live ? ep.videoId : '', // página do programa (/p/<videoId>/)
    });
  }
}

