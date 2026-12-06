// recurso:busca — campo de busca no topo do guia (role=search + combobox/listbox com aria-activedescendant).
// Canais (número, nome, categoria) e programas (título, criador) de hoje + próximos dias; índice construído
// uma vez (preguiçoso, na 1ª busca) e refeito só se envelhecer. Resultados em fluxo, dentro do guia:
// nada sobre o iframe. Celular: lupa abre o campo por cima do título do guia (sem layout shift).
// Atalho "/" (desktop). Kids: busca só nos canais já filtrados (estado.canais do modo kids).
import { construirIndice, buscar } from '../busca-indice.js';

const SVG = 'http://www.w3.org/2000/svg';
const LUPA = 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20';
function icone(d) {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); s.append(p); return s;
}
const el = (tag, at = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) if (v != null) e.setAttribute(k, v); e.append(...filhos); return e; };
const emCampo = (e) => !!e?.closest?.('input, select, textarea, [contenteditable="true"]');
const DEBOUNCE_MS = 120;
const VIDA_INDICE_MS = 60 * 60_000;

export function montarBusca({ t, idioma, obterCanais, epocaMs, fimJanela, sintonizar, mostrarDetalhe, aviso, topo = document.querySelector('.guia-topo') }) {
  if (!topo) return null;
  const hora = new Intl.DateTimeFormat(idioma, { hour: '2-digit', minute: '2-digit' });
  const diaCurto = new Intl.DateTimeFormat(idioma, { weekday: 'short' });
  const diaLongo = new Intl.DateTimeFormat(idioma, { weekday: 'long', day: 'numeric', month: 'long' });
  const categoria = (c) => { const k = `categorias.${c}`; const v = t(k); return v === k ? c : v; };

  // ---------- campo ----------
  const abrir = el('button', { type: 'button', class: 'botao botao-icone busca-abrir', 'aria-label': t('busca.abrir'), 'aria-expanded': 'false', 'aria-controls': 'busca-campo' }, icone(LUPA));
  const campo = el('input', { id: 'busca-q', type: 'search', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'busca-lista',
    autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: t('busca.placeholder'), 'aria-describedby': 'busca-dica' });
  const rotulo = el('label', { for: 'busca-q', class: 'sr' }, t('busca.rotulo'));
  const fechar = el('button', { type: 'button', class: 'botao botao-leve botao-icone busca-fechar', 'aria-label': t('busca.fechar') }, icone('M6 6l12 12M18 6L6 18'));
  const atalho = el('kbd', { class: 'busca-atalho', 'aria-hidden': 'true' }, '/');
  const caixa = el('div', { id: 'busca-campo', class: 'busca-campo' }, icone(LUPA), rotulo, campo, atalho, fechar);
  const form = el('form', { class: 'busca', role: 'search', 'aria-label': t('busca.rotulo') }, abrir, caixa);
  form.setAttribute('novalidate', '');
  topo.querySelector('h2')?.after(form);

  // ---------- resultados (em fluxo, abaixo do topo do guia) ----------
  const status = el('p', { class: 'sr', role: 'status', 'aria-live': 'polite' });
  const lista = el('div', { id: 'busca-lista', role: 'listbox', 'aria-label': t('busca.resultados') });
  const vazio = el('p', { class: 'busca-vazio', hidden: '' });
  const dica = el('p', { id: 'busca-dica', class: 'sr' }, t('busca.dica'));
  const painel = el('div', { id: 'busca-resultados', class: 'busca-resultados', hidden: '' }, lista, vazio);
  topo.after(painel); painel.after(status); status.after(dica);

  let indice = null, opcoes = [], ativo = -1, timer = 0;
  const obterIndice = () => {
    const agora = Date.now();
    if (!indice || agora - indice.criadoEm > VIDA_INDICE_MS) {
      indice = construirIndice({ canais: obterCanais(), epocaMs: epocaMs(), de: agora, ate: fimJanela(), categoria });
    }
    return indice;
  };

  const quando = (p, agora) => {
    const mesmoDia = new Date(p.inicio).toDateString() === new Date(agora).toDateString();
    return mesmoDia ? t('busca.hoje', { hora: hora.format(p.inicio) }) : `${diaCurto.format(p.inicio)} ${hora.format(p.inicio)}`;
  };
  const selo = (estado) => el('span', { class: `busca-selo busca-selo-${estado}` }, t(`busca.selo.${estado}`));

  function opcao(i, conteudo, acao) {
    const o = el('div', { role: 'option', id: `busca-o-${i}`, class: 'busca-opcao', 'aria-selected': 'false' }, ...conteudo);
    o.addEventListener('click', () => { mover(i); acao(); });
    o.addEventListener('pointermove', () => { if (ativo !== i) mover(i, false); });
    opcoes.push({ el: o, acao });
    return o;
  }

  function desenhar(q) {
    const agora = Date.now();
    const r = buscar(obterIndice(), q, agora, { maxCanais: 6, maxProgramas: 10 });
    opcoes = []; ativo = -1; lista.replaceChildren();
    campo.removeAttribute('aria-activedescendant');
    let i = 0;
    if (r.canais.length) {
      const g = el('div', { role: 'group', 'aria-labelledby': 'busca-g-canais', class: 'busca-grupo' }, el('div', { id: 'busca-g-canais', role: 'presentation', class: 'busca-grupo-titulo' }, t('busca.canais')));
      for (const c of r.canais) {
        g.append(opcao(i++, [
          el('span', { class: 'busca-num' }, String(c.numero)),
          el('span', { class: 'busca-texto' }, el('span', { class: 'busca-titulo' }, c.nome), el('span', { class: 'busca-meta' }, c.categoria)),
          ...(c.live ? [selo('aovivo')] : []),
        ], () => ativarCanal(c)));
      }
      lista.append(g);
    }
    if (r.programas.length) {
      const g = el('div', { role: 'group', 'aria-labelledby': 'busca-g-programas', class: 'busca-grupo' }, el('div', { id: 'busca-g-programas', role: 'presentation', class: 'busca-grupo-titulo' }, t('busca.programas')));
      for (const p of r.programas) {
        const meta = `${t('busca.canal', { numero: p.numero, nome: p.canal })}${p.criador ? ` · ${p.criador}` : ''}`;
        g.append(opcao(i++, [
          el('span', { class: 'busca-hora' }, p.estado === 'depois' ? quando(p, agora) : hora.format(Math.max(p.inicio, agora))),
          el('span', { class: 'busca-texto' }, el('span', { class: 'busca-titulo' }, p.titulo), el('span', { class: 'busca-meta' }, meta)),
          selo(p.estado),
        ], () => ativarPrograma(p)));
      }
      lista.append(g);
    }
    const n = opcoes.length;
    lista.hidden = !n;
    vazio.hidden = !!n; vazio.textContent = n ? '' : t('busca.nada', { q });
    painel.hidden = false;
    campo.setAttribute('aria-expanded', String(n > 0));
    status.textContent = n ? t('busca.contagem', { canais: r.canais.length, programas: r.programas.length }) : t('busca.nada', { q });
  }

  function mover(i, rolar = true) {
    if (!opcoes.length) return;
    if (ativo >= 0) opcoes[ativo].el.setAttribute('aria-selected', 'false');
    ativo = (i + opcoes.length) % opcoes.length;
    const o = opcoes[ativo].el;
    o.setAttribute('aria-selected', 'true');
    campo.setAttribute('aria-activedescendant', o.id);
    if (rolar) o.scrollIntoView({ block: 'nearest' }); // rola a página até a opção (a lista não tem rolagem própria)
  }

  function fecharLista() {
    painel.hidden = true; lista.replaceChildren(); opcoes = []; ativo = -1;
    campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant');
  }
  function limpar() { campo.value = ''; fecharLista(); status.textContent = ''; }

  function ativarCanal(c) {
    sintonizar(c.id); fecharLista();
    aviso?.(t('busca.sintonizando', { canal: `${c.numero} ${c.nome}` }));
    campo.focus();
  }
  function ativarPrograma(p) {
    if (p.estado !== 'depois') { ativarCanal({ id: p.canalId, numero: p.numero, nome: p.canal }); return; }
    fecharLista();
    mostrarDetalhe({
      canal: `${p.numero} ${p.canal}`, quando: t('guia.detalheQuando', { dia: diaLongo.format(p.inicio), inicio: hora.format(p.inicio), fim: hora.format(p.fim) }),
      titulo: p.titulo, criador: p.criador ? t('player.por', { criador: p.criador }) : '', futuro: true, canalId: p.canalId, inicio: p.inicio, voltarPara: 'busca-q',
    });
    const box = document.getElementById('guia-detalhe');
    box?.scrollIntoView({ block: 'nearest' });
    (box?.querySelector('.rec-lembrar') ?? box?.querySelector('button'))?.focus();
  }

  // ---------- eventos ----------
  campo.addEventListener('input', () => {
    clearTimeout(timer);
    const q = campo.value;
    if (!q.trim()) { fecharLista(); status.textContent = ''; return; }
    timer = setTimeout(() => desenhar(q), DEBOUNCE_MS);
  });
  campo.addEventListener('keydown', (e) => {
    const aberto = !painel.hidden && opcoes.length > 0;
    switch (e.key) {
      case 'ArrowDown':
        if (!campo.value.trim()) return; // nada a listar: o D-pad da TV segue para fora
        e.preventDefault();
        if (painel.hidden) { clearTimeout(timer); desenhar(campo.value); }
        if (opcoes.length) mover(ativo + 1);
        break;
      case 'ArrowUp':
        if (!aberto || ativo < 0) return; // sem opção ativa: deixa o D-pad sair do campo
        e.preventDefault(); if (ativo === 0) { opcoes[0].el.setAttribute('aria-selected', 'false'); ativo = -1; campo.removeAttribute('aria-activedescendant'); } else mover(ativo - 1);
        break;
      case 'Enter': {
        e.preventDefault();
        clearTimeout(timer);
        if (campo.value.trim() && painel.hidden) desenhar(campo.value);
        const alvo = opcoes[ativo >= 0 ? ativo : 0];
        alvo?.acao();
        break;
      }
      case 'Escape':
        if (!painel.hidden && opcoes.length) { e.preventDefault(); e.stopPropagation(); fecharLista(); }
        else if (campo.value) { e.preventDefault(); e.stopPropagation(); limpar(); }
        else if (form.classList.contains('aberta')) { e.preventDefault(); e.stopPropagation(); recolher(); }
        break;
      default:
    }
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  // celular: lupa abre o campo por cima do título (mesma altura: sem layout shift)
  const expandir = () => { form.classList.add('aberta'); abrir.setAttribute('aria-expanded', 'true'); campo.focus(); };
  const recolher = () => { limpar(); form.classList.remove('aberta'); abrir.setAttribute('aria-expanded', 'false'); abrir.focus(); };
  abrir.addEventListener('click', expandir);
  fechar.addEventListener('click', recolher);

  // atalho "/" (fora de campos de texto)
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || emCampo(e.target) || e.defaultPrevented) return;
    if (form.closest('[hidden], [inert]')) return;
    e.preventDefault();
    if (getComputedStyle(abrir).display !== 'none') expandir(); else campo.focus();
    topo.scrollIntoView({ block: 'nearest' });
  });

  return { campo, limpar, desenhar };
}
