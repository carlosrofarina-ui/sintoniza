// recurso:minha-grade — editor no guia (painel inline, nunca sobre o vídeo): marcar canais, ordenar por
// arrastar ou ↑/↓ (teclado e D-pad), "Adicionar favoritos" e a chave "Só minha grade".
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function montarMinhaGrade({ t, grade, base, favoritos, aoMudar, topo = document.querySelector('.guia-topo'), depois = document.getElementById('filtros') }) {
  const abrir = el('button', 'botao botao-leve mg-abrir'); abrir.type = 'button'; abrir.id = 'mg-abrir';
  abrir.setAttribute('aria-expanded', 'false'); abrir.setAttribute('aria-controls', 'minha-grade');
  const abrirTxt = el('span', null, t('minhaGrade.titulo')), selo = el('span', 'mg-selo', t('minhaGrade.ligada'));
  abrir.append(abrirTxt, selo);
  topo.insertBefore(abrir, document.getElementById('guia-alternar'));

  const painel = el('section', 'minha-grade'); painel.id = 'minha-grade'; painel.hidden = true;
  painel.setAttribute('aria-labelledby', 'mg-titulo');
  const h = el('h3', 'mg-titulo', t('minhaGrade.titulo')); h.id = 'mg-titulo';
  const dica = el('p', 'mg-dica', t('minhaGrade.dica'));
  const acoes = el('div', 'mg-acoes');
  const ligar = el('button', 'botao mg-ligar', t('minhaGrade.so')); ligar.type = 'button'; ligar.id = 'mg-ligar';
  const usarFav = el('button', 'botao', t('minhaGrade.usarFavoritos')); usarFav.type = 'button'; usarFav.id = 'mg-favoritos';
  acoes.append(ligar, usarFav);
  const hEsc = el('h4', 'mg-sub', t('minhaGrade.escolhidos')); hEsc.id = 'mg-sub-esc';
  const lista = el('ol', 'mg-lista'); lista.id = 'mg-lista'; lista.setAttribute('aria-labelledby', 'mg-sub-esc');
  const vazio = el('p', 'mg-vazio', t('minhaGrade.vazia'));
  const hOut = el('h4', 'mg-sub', t('minhaGrade.outros')); hOut.id = 'mg-sub-out';
  const outros = el('ul', 'mg-outros'); outros.id = 'mg-outros'; outros.setAttribute('aria-labelledby', 'mg-sub-out');
  const status = el('p', 'sr'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  painel.append(h, dica, acoes, hEsc, vazio, lista, hOut, outros, status);
  depois.before(painel);

  const nomeDe = (c) => `${c.numero} ${c.nome}`;
  const anunciar = (msg) => { status.textContent = msg; };
  let arrastando = null;

  function mudou(foco) { desenhar(foco); aoMudar(); }
  function botao(txt, rotulo, fn, cls = '') {
    const b = el('button', `botao mg-mini ${cls}`.trim()); b.type = 'button'; b.setAttribute('aria-label', rotulo);
    const s = el('span', null, txt); s.setAttribute('aria-hidden', 'true'); b.append(s);
    b.addEventListener('click', fn); return b;
  }

  function desenhar(foco) {
    const todos = base(), porId = new Map(todos.map((c) => [c.id, c]));
    const escolhidos = grade.ids.map((id) => porId.get(id)).filter(Boolean);
    ligar.setAttribute('aria-pressed', String(grade.ligado));
    ligar.disabled = !escolhidos.length && !grade.ligado;
    selo.hidden = !(grade.ligado && escolhidos.length);
    usarFav.disabled = !favoritos().some((id) => porId.has(id) && !grade.tem(id));
    vazio.hidden = !!escolhidos.length;
    lista.replaceChildren(...escolhidos.map((c, i) => {
      const li = el('li', 'mg-item'); li.dataset.id = c.id; li.draggable = true;
      const nome = el('span', 'mg-nome'); nome.append(el('span', 'mg-num', c.numero), ` ${c.nome}`);
      const n = nomeDe(c);
      const cima = botao('↑', t('minhaGrade.subir', { canal: n }), () => { grade.mover(c.id, -1); anunciar(t('minhaGrade.posicao', { canal: n, n: grade.ids.indexOf(c.id) + 1 })); mudou(`[data-id="${c.id}"] .mg-cima`); }, 'mg-cima');
      const baixo = botao('↓', t('minhaGrade.descer', { canal: n }), () => { grade.mover(c.id, 1); anunciar(t('minhaGrade.posicao', { canal: n, n: grade.ids.indexOf(c.id) + 1 })); mudou(`[data-id="${c.id}"] .mg-baixo`); }, 'mg-baixo');
      const tirar = botao('✕', t('minhaGrade.remover', { canal: n }), () => { grade.remover(c.id); anunciar(t('minhaGrade.removido', { canal: n })); mudou('#mg-lista .mg-item:not([hidden]) .mg-baixo, #mg-outros button'); }, 'mg-tirar');
      cima.disabled = i === 0; baixo.disabled = i === escolhidos.length - 1;
      li.addEventListener('dragstart', (e) => { arrastando = c.id; li.classList.add('arrastando'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); });
      li.addEventListener('dragend', () => { arrastando = null; li.classList.remove('arrastando'); });
      li.addEventListener('dragover', (e) => { if (arrastando && arrastando !== c.id) e.preventDefault(); });
      li.addEventListener('drop', (e) => { e.preventDefault(); if (!arrastando) return; grade.moverPara(arrastando, grade.ids.indexOf(c.id)); mudou(); });
      li.append(nome, cima, baixo, tirar);
      return li;
    }));
    outros.replaceChildren(...todos.filter((c) => !grade.tem(c.id)).map((c) => {
      const li = el('li');
      const b = el('button', 'botao mg-add'); b.type = 'button'; b.dataset.id = c.id;
      b.setAttribute('aria-label', t('minhaGrade.adicionar', { canal: nomeDe(c) }));
      const mais = el('span', 'mg-mais', '+'); mais.setAttribute('aria-hidden', 'true');
      b.append(mais, el('span', 'mg-num', c.numero), ` ${c.nome}`);
      b.addEventListener('click', () => { grade.adicionar(c.id); anunciar(t('minhaGrade.adicionado', { canal: nomeDe(c) })); mudou(`#mg-lista [data-id="${c.id}"] .mg-cima`); });
      li.append(b); return li;
    }));
    if (foco) (painel.querySelector(`${foco}:not(:disabled)`) ?? painel.querySelector('#mg-lista button:not(:disabled), #mg-outros button') ?? ligar).focus();
  }

  abrir.addEventListener('click', () => {
    const aberto = painel.hidden; painel.hidden = !aberto; abrir.setAttribute('aria-expanded', String(aberto));
    if (aberto) { desenhar(); painel.querySelector('button:not(:disabled)')?.focus(); } // chave desabilitada com grade vazia: 1º botão útil
  });
  ligar.addEventListener('click', () => {
    grade.ligar(!grade.ligado);
    anunciar(t(grade.ligado ? 'minhaGrade.anuncioLigada' : 'minhaGrade.anuncioDesligada'));
    mudou('#mg-ligar');
  });
  usarFav.addEventListener('click', () => { grade.usarFavoritos(favoritos().filter((id) => base().some((c) => c.id === id))); mudou('#mg-ligar'); });
  desenhar();
  return { desenhar };
}
