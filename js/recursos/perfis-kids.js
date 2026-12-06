// recurso:perfis-kids (item 40) — perfis de criança, limite diário, hora de dormir e PIN dos pais, só no aparelho.
// Telas "Quem vai assistir?" e "acabou o tempo"/"hora de dormir" ficam NO LUGAR do vídeo: o player é parado e a
// .tela-video fica oculta (nada sobre o iframe). Pedidos de PIN são formulários em linha (não-modais).
// Lógica pura em js/perfis.js; aqui só DOM. Montado só no modo kids (js/app.js).
import { AVATARES, FAIXAS, LIMITES_MIN, MAX_PERFIS, estadoPerfil, novoPerfil, validarPerfil, pinValido, Loja, Relogio, Tentativas } from '../perfis.js';
import { novoDesafio, conferirPortao } from '../kids.js';

export const TOCANDO = 1; // YT.PlayerState.PLAYING
export const MARCAR_MS = 15_000;
export const SEGURAR_REDEFINIR_MS = 5000;

/** Tempo esgotado / dormir / "Quem vai assistir?": TODO caminho que toca vídeo passa por player.tocar() ou
 *  player.retomar() (CH±, guia, busca, deep link, favorito/lembrete, D-pad, Retomador da trava). Enquanto `parado()`,
 *  nenhum dos dois chega ao YouTube; parar() segue livre. Idempotente. */
export function guardarPlayer(player, parado) {
  if (!player || player.__guardado) return player;
  const tocar = player.tocar?.bind(player), retomar = player.retomar?.bind(player);
  if (tocar) player.tocar = (...a) => (parado() ? Promise.resolve() : tocar(...a));
  if (retomar) player.retomar = (...a) => (parado() ? undefined : retomar(...a));
  player.__guardado = true;
  return player;
}

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, at = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
export const el = (tag, at = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) { if (v === false || v == null) continue; e.setAttribute(k, v === true ? '' : v); }
  e.append(...filhos.filter((f) => f != null)); return e;
};

// ---------- avatares (SVG da marca, sem fotos) ----------
const DESENHOS = {
  foguete: [['path', { d: 'M32 10c8 6 11 16 9 28H23c-2-12 1-22 9-28z' }], ['circle', { class: 'av-claro', cx: 32, cy: 27, r: 4 }], ['path', { class: 'av-claro', d: 'M23 38l-6 8h8zM41 38l6 8h-8z' }], ['path', { class: 'av-chama', d: 'M28 40h8l-4 10z' }]],
  estrela: [['path', { d: 'M32 12l5.9 12 13.1 1.9-9.5 9.3 2.3 13.1L32 42.1l-11.8 6.2 2.3-13.1-9.5-9.3 13.1-1.9z' }]],
  planeta: [['circle', { cx: 32, cy: 32, r: 12 }], ['ellipse', { class: 'av-traco', cx: 32, cy: 32, rx: 20, ry: 6, transform: 'rotate(-20 32 32)' }]],
  lua: [['path', { d: 'M38 14a18 18 0 1 0 12 30 14 14 0 1 1-12-30z' }], ['circle', { class: 'av-claro', cx: 44, cy: 20, r: 2 }]],
  nuvem: [['path', { d: 'M20 44a8 8 0 0 1 0-16 11 11 0 0 1 21-3 9 9 0 0 1 3 19z' }]],
  peixe: [['path', { d: 'M14 32c6-9 20-12 30-4l8-6v20l-8-6c-10 8-24 5-30-4z' }], ['circle', { class: 'av-claro', cx: 24, cy: 30, r: 2.4 }]],
  gato: [['path', { d: 'M18 22l5-9 6 7h6l6-7 5 9v14a14 12 0 0 1-28 0z' }], ['circle', { class: 'av-claro', cx: 26, cy: 32, r: 2.2 }], ['circle', { class: 'av-claro', cx: 38, cy: 32, r: 2.2 }]],
  cometa: [['circle', { cx: 40, cy: 24, r: 8 }], ['path', { class: 'av-traco', d: 'M34 30L14 50M30 24L16 34M40 32L30 46' }]],
};
export function avatar(id, classe = '') {
  const svg = s('svg', { viewBox: '0 0 64 64', class: `avatar av-${id} ${classe}`.trim(), 'aria-hidden': 'true', focusable: 'false' });
  svg.append(s('circle', { class: 'av-fundo', cx: 32, cy: 32, r: 31 }));
  for (const [tag, at] of DESENHOS[id] ?? DESENHOS.estrela) svg.append(s(tag, { class: 'av-forma', ...at }));
  return svg;
}

// ---------- portão dos adultos: PIN (se existir) ou a conta de hoje ----------
/** @returns {{ temPin():boolean, pergunta():string, conferir(v):Promise<{ok:boolean, erro?:string}> }} */
export function criarAdulto({ t, loja, tentativas }) {
  let desafio = null;
  const bloqueio = (ms) => t('perfis.pinBloqueado', { min: Math.ceil(ms / 60_000) });
  return {
    temPin: () => loja.temPin(),
    pergunta() {
      if (loja.temPin()) return t('perfis.pinPedir');
      desafio = novoDesafio(); return t('kids.portaoPergunta', desafio);
    },
    async conferir(v) {
      if (!loja.temPin()) return conferirPortao(desafio, v) ? { ok: true } : { ok: false, erro: t('kids.portaoErro') };
      const b = tentativas.bloqueadoMs(); if (b) return { ok: false, erro: bloqueio(b) };
      if (await loja.conferirPin(String(v).trim())) { tentativas.acerto(); return { ok: true }; }
      tentativas.erro(); const b2 = tentativas.bloqueadoMs();
      return { ok: false, erro: b2 ? bloqueio(b2) : t('perfis.pinErrado') };
    },
  };
}

let seq = 0;
/** Formulário em linha do adulto (PIN ou conta). "Esqueci o PIN" leva à redefinição. */
function formAdulto({ t, adulto, loja, titulo, aoOk, aoCancelar }) {
  const id = `adulto-${++seq}`;
  const pin = adulto.temPin();
  const rotulo = el('label', { for: id }, adulto.pergunta());
  const campo = el('input', { id, class: 'campo-pin', inputmode: 'numeric', autocomplete: 'off', required: true, ...(pin ? { type: 'password', maxlength: 4, pattern: '[0-9]{4}' } : {}) });
  const erro = el('p', { class: 'aviso perfis-erro', role: 'alert' });
  const ok = el('button', { class: 'botao botao-forte', type: 'submit' }, t('kids.confirmar'));
  const cancelar = aoCancelar ? el('button', { class: 'botao', type: 'button' }, t('kids.cancelar')) : null;
  const esqueci = pin ? el('button', { class: 'botao botao-leve perfis-esqueci', type: 'button' }, t('perfis.esqueci')) : null;
  const form = el('form', { class: 'perfis-adulto', 'aria-labelledby': `${id}-t` }, el('h3', { id: `${id}-t` }, titulo ?? t('kids.portaoTitulo')), rotulo, campo, erro,
    el('div', { class: 'portao-acoes' }, esqueci, cancelar, ok));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = await adulto.conferir(campo.value);
    if (r.ok) { aoOk(); return; }
    erro.textContent = r.erro; campo.value = ''; campo.focus();
  });
  cancelar?.addEventListener('click', aoCancelar);
  esqueci?.addEventListener('click', () => form.replaceWith(formRedefinir({ t, loja, aoCancelar: () => form.isConnected || aoCancelar?.() })));
  queueMicrotask(() => campo.focus({ preventScroll: true }));
  return form;
}

/** Esqueci o PIN: aviso claro + conta + segurar 5 s → apaga PIN e perfis (sem recuperação). */
function formRedefinir({ t, loja, aoCancelar }) {
  const desafio = novoDesafio(); const id = `redef-${++seq}`;
  const campo = el('input', { id, inputmode: 'numeric', autocomplete: 'off', required: true });
  const erro = el('p', { class: 'aviso perfis-erro', role: 'alert' });
  const segurar = el('button', { class: 'botao perfis-segurar', type: 'button', 'aria-describedby': `${id}-av` }, t('perfis.redefinirSegurar'));
  let ini = 0, raf = 0;
  const parar = () => { cancelAnimationFrame(raf); raf = 0; segurar.style.setProperty('--p', '0'); };
  const comecar = () => {
    if (raf) return;
    if (!conferirPortao(desafio, campo.value)) { erro.textContent = t('kids.portaoErro'); campo.focus(); return; }
    ini = performance.now();
    const passo = (agora) => {
      const p = Math.min(1, (agora - ini) / SEGURAR_REDEFINIR_MS); segurar.style.setProperty('--p', String(p));
      if (p >= 1) { parar(); loja.redefinir(); location.reload(); } else raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
  };
  segurar.addEventListener('pointerdown', (e) => { e.preventDefault(); segurar.setPointerCapture?.(e.pointerId); comecar(); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) segurar.addEventListener(ev, parar);
  segurar.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); comecar(); } });
  segurar.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') parar(); });
  const voltar = el('button', { class: 'botao', type: 'button' }, t('kids.cancelar'));
  voltar.addEventListener('click', () => aoCancelar?.());
  return el('div', { class: 'perfis-adulto perfis-redefinir', role: 'group', 'aria-labelledby': `${id}-t` },
    el('h3', { id: `${id}-t` }, t('perfis.redefinirTitulo')),
    el('p', { id: `${id}-av`, class: 'perfis-alerta' }, t('perfis.redefinirAviso')),
    el('label', { for: id }, t('kids.portaoPergunta', desafio)), campo, erro,
    el('div', { class: 'portao-acoes' }, voltar, segurar));
}

/** Criar o PIN (digitado 2x). */
function formCriarPin({ t, loja, aoOk }) {
  const a = el('input', { id: 'pin-novo', type: 'password', inputmode: 'numeric', maxlength: 4, pattern: '[0-9]{4}', autocomplete: 'off', required: true });
  const b = el('input', { id: 'pin-repetir', type: 'password', inputmode: 'numeric', maxlength: 4, pattern: '[0-9]{4}', autocomplete: 'off', required: true });
  const erro = el('p', { class: 'aviso perfis-erro', role: 'alert' });
  const form = el('form', { class: 'perfis-adulto', 'aria-labelledby': 'pin-criar-t' }, el('h3', { id: 'pin-criar-t' }, t('perfis.pinCriarTitulo')),
    el('p', { class: 'dica' }, t('perfis.pinCriarDica')),
    el('label', { for: 'pin-novo' }, t('perfis.pinNovo')), a, el('label', { for: 'pin-repetir' }, t('perfis.pinRepetir')), b, erro,
    el('div', { class: 'portao-acoes' }, el('button', { class: 'botao botao-forte', type: 'submit' }, t('perfis.pinCriar'))));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!pinValido(a.value)) { erro.textContent = t('perfis.pinFormato'); a.focus(); return; }
    if (a.value !== b.value) { erro.textContent = t('perfis.pinDiferente'); b.value = ''; b.focus(); return; }
    await loja.definirPin(a.value); aoOk();
  });
  queueMicrotask(() => a.focus({ preventScroll: true }));
  return form;
}

const rotuloLimite = (t, m) => (m == null ? t('perfis.semLimite') : t('timer.min', { n: m }));

/** Formulário do perfil (novo ou edição). */
function formPerfil({ t, perfil, aoSalvar, aoCancelar }) {
  const p = perfil ?? novoPerfil({ nome: '', avatar: AVATARES[0], faixa: '4-6' });
  const id = (x) => `perfil-${x}`;
  const nome = el('input', { id: id('nome'), maxlength: 20, autocomplete: 'off', required: true, value: p.nome });
  const avs = el('div', { class: 'perfis-avatares', role: 'radiogroup', 'aria-labelledby': id('av-t') },
    ...AVATARES.map((a) => el('label', { class: 'perfis-av-opcao' }, el('input', { type: 'radio', name: id('av'), value: a, checked: a === p.avatar }), avatar(a), el('span', { class: 'sr' }, t(`perfis.avatar.${a}`)))));
  const sel = (x, opcoes, atual) => el('select', { id: id(x) }, ...opcoes.map(([v, r]) => el('option', { value: v, selected: String(v) === String(atual ?? '') }, r)));
  const faixa = sel('faixa', Object.keys(FAIXAS).map((f) => [f, t(`perfis.faixa.${f}`)]), p.faixa);
  const limite = sel('limite', [['', t('perfis.semLimite')], ...LIMITES_MIN.map((m) => [m, rotuloLimite(t, m)])], p.limiteMin);
  const usarDormir = el('input', { id: id('usa-dormir'), type: 'checkbox', checked: Boolean(p.dormir) });
  const dormir = el('input', { id: id('dormir'), type: 'time', value: p.dormir ?? '20:00', disabled: !p.dormir });
  const acordar = el('input', { id: id('acordar'), type: 'time', value: p.acordar ?? '07:00', disabled: !p.dormir });
  usarDormir.addEventListener('change', () => { dormir.disabled = acordar.disabled = !usarDormir.checked; });
  const erro = el('p', { class: 'aviso perfis-erro', role: 'alert' });
  const campo = (rot, c) => el('div', { class: 'perfis-campo' }, el('label', { for: c.id }, rot), c);
  const form = el('form', { class: 'perfis-form', 'aria-labelledby': id('t') },
    el('h3', { id: id('t') }, perfil ? t('perfis.editarTitulo', { nome: perfil.nome }) : t('perfis.novoTitulo')),
    campo(t('perfis.nome'), nome),
    el('p', { id: id('av-t'), class: 'perfis-rotulo' }, t('perfis.avatarRotulo')), avs,
    campo(t('perfis.faixaRotulo'), faixa), campo(t('perfis.limiteRotulo'), limite),
    el('div', { class: 'perfis-campo perfis-chave' }, usarDormir, el('label', { for: usarDormir.id }, t('perfis.usarDormir'))),
    el('div', { class: 'perfis-horas' }, campo(t('perfis.dormir'), dormir), campo(t('perfis.acordar'), acordar)),
    erro,
    el('div', { class: 'portao-acoes' }, el('button', { class: 'botao', type: 'button', 'data-acao': 'cancelar' }, t('kids.cancelar')), el('button', { class: 'botao botao-forte', type: 'submit' }, t('perfis.salvar'))));
  form.querySelector('[data-acao=cancelar]').addEventListener('click', aoCancelar);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const novo = { ...p, nome: nome.value.trim(), avatar: form.querySelector(`input[name="${id('av')}"]:checked`)?.value, faixa: faixa.value,
      limiteMin: limite.value ? Number(limite.value) : null, dormir: usarDormir.checked ? dormir.value : null, acordar: acordar.value || '07:00' };
    const e = validarPerfil(novo);
    if (e.length) { erro.textContent = t(`perfis.invalido.${e[0]}`); form.querySelector(`#${id(e[0] === 'limiteMin' ? 'limite' : e[0])}`)?.focus(); return; }
    aoSalvar(novo);
  });
  queueMicrotask(() => nome.focus({ preventScroll: true }));
  return form;
}

/**
 * @param {object} o { t, moldura, tela (.tela-video), painel (#kids-painel), atalhos (#kids-atalhos), player, aviso(msg),
 *   travaTela {aoMudar(on)}, retomar() (volta a sintonizar o canal atual), storage?, agora? }
 */
export function montarPerfisKids({ t, moldura, tela, painel, atalhos, player, aviso = () => {}, travaTela = null, retomar = () => {}, storage = globalThis.localStorage, agora = () => Date.now() }) {
  const loja = new Loja(storage);
  const relogio = new Relogio({ storage, agora });
  const tentativas = new Tentativas({ storage, agora });
  const adulto = criarAdulto({ t, loja, tentativas });
  const perfil = loja.ativo();
  let parado = false, avisado = false;
  guardarPlayer(player, () => parado);

  const telaKids = el('section', { class: 'kids-tela', hidden: true, 'aria-live': 'polite', tabindex: '-1' });
  tela.after(telaKids);
  const mostrarTela = (...filhos) => {
    player.parar?.(); relogio.pausar(); parado = true;
    tela.hidden = true; telaKids.replaceChildren(...filhos); telaKids.hidden = false;
    document.documentElement.classList.add('kids-parado'); // CSS esconde controles e guia: só a tela calma e "Área dos pais"
  };
  const esconderTela = () => { telaKids.hidden = true; telaKids.replaceChildren(); tela.hidden = false; parado = false; document.documentElement.classList.remove('kids-parado'); travaTela?.aoMudar(false); };

  // ---------- "Quem vai assistir?" ----------
  function escolher() {
    const lista = el('ul', { class: 'perfis-lista', role: 'list' });
    for (const p of loja.perfis()) {
      const b = el('button', { class: 'perfis-escolha', type: 'button' }, avatar(p.avatar, 'avatar-grande'), el('span', { class: 'perfis-nome' }, p.nome));
      b.addEventListener('click', () => { loja.ativar(p.id); location.reload(); });
      lista.append(el('li', {}, b));
    }
    const pais = el('button', { class: 'botao botao-leve', type: 'button' }, t('perfis.areaPais'));
    pais.addEventListener('click', () => abrirPais());
    mostrarTela(el('div', { class: 'kids-tela-corpo perfis-quem' }, el('h2', {}, t('perfis.quem')), lista, pais));
    lista.querySelector('button')?.focus({ preventScroll: true });
    moldura?.scrollIntoView?.({ block: 'nearest' }); scrollTo?.(0, 0);
  }

  // ---------- acabou o tempo / hora de dormir ----------
  function fim(tipo) {
    if (parado && telaKids.dataset.tipo === tipo) return;
    travaTela?.aoMudar(true);
    const cena = el('div', { class: `kids-tela-corpo kids-fim kids-fim-${tipo}` });
    const ceu = el('div', { class: 'kids-fim-ceu', 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 10 10', class: 'kids-fim-lua' }), avatar(perfil.avatar, 'avatar-grande'));
    ceu.firstChild.append(s('path', { d: 'M6 1a4 4 0 1 0 3 6.5A3.2 3.2 0 1 1 6 1z' }));
    const titulo = el('h2', { id: 'kids-fim-titulo' }, t(tipo === 'dormir' ? 'perfis.dormirTitulo' : 'perfis.tempoTitulo', { nome: perfil.nome }));
    const texto = el('p', {}, t(tipo === 'dormir' ? 'perfis.dormirTexto' : 'perfis.tempoTexto', { hora: perfil.acordar ?? '07:00' }));
    const pais = el('button', { class: 'botao botao-leve', type: 'button' }, t('perfis.areaPais'));
    const zona = el('div', { class: 'kids-fim-pais' }, pais);
    pais.addEventListener('click', () => {
      zona.replaceChildren(formAdulto({ t, adulto, loja, aoCancelar: () => { zona.replaceChildren(pais); pais.focus(); }, aoOk: () => {
        const opc = el('div', { class: 'kids-fim-opcoes', role: 'group', 'aria-label': t('perfis.areaPais') });
        const botao = (rot, fn, forte) => { const b = el('button', { class: `botao${forte ? ' botao-forte' : ''}`, type: 'button' }, rot); b.addEventListener('click', fn); opc.append(b); return b; };
        if (tipo === 'tempo') for (const m of [15, 30]) botao(t('perfis.estender', { n: m }), () => { relogio.estender(perfil.id, m); avisado = false; esconderTela(); aviso(t('perfis.estendido', { n: m })); retomar(); }, m === 15);
        botao(t('perfis.trocar'), () => { loja.desativar(); location.reload(); });
        botao(t('kids.sair'), () => { loja.desativar(); location.href = './'; });
        zona.replaceChildren(opc); opc.querySelector('button').focus();
      } }));
    });
    cena.dataset.tipo = tipo;
    cena.append(ceu, titulo, texto, zona);
    telaKids.dataset.tipo = tipo;
    mostrarTela(cena);
    telaKids.setAttribute('aria-labelledby', 'kids-fim-titulo');
    pais.focus({ preventScroll: true });
  }

  function verificar() {
    if (!perfil || (parado && !telaKids.dataset.tipo)) return;
    relogio.marcar();
    const st = estadoPerfil(perfil, relogio.usadoMs(perfil.id), relogio.extraMs(perfil.id), new Date(agora()));
    if (st.estado === 'dormir') fim('dormir');
    else if (st.estado === 'esgotado') fim('tempo');
    else if (st.estado === 'aviso' && !avisado) { avisado = true; aviso(t('perfis.avisoFim', { min: Math.max(1, Math.ceil(st.restanteMs / 60_000)), nome: perfil.nome })); }
  }

  // ---------- área dos pais: perfis, PIN, limites ----------
  const area = el('section', { class: 'perfis-pais', 'aria-labelledby': 'perfis-pais-t' });
  const corpo = el('div', { class: 'perfis-pais-corpo' });
  const abrirBtn = el('button', { id: 'perfis-abrir', class: 'botao', type: 'button' }, t(loja.perfis().length ? 'perfis.gerenciar' : 'perfis.criarPrimeiro'));
  area.append(el('h2', { id: 'perfis-pais-t' }, t('perfis.titulo')), el('p', { class: 'dica' }, t('perfis.dica')), corpo);
  corpo.append(abrirBtn);
  painel.append(area);
  abrirBtn.addEventListener('click', () => abrirPais());

  function abrirPais() {
    // na tela "Quem vai assistir?" a área dos pais abre ali mesmo; senão, no painel kids
    const alvo = parado && !telaKids.dataset.tipo ? telaKids.querySelector('.kids-tela-corpo') ?? corpo : corpo;
    const voltar = () => { if (alvo === corpo) { corpo.replaceChildren(abrirBtn); abrirBtn.focus(); } else escolher(); };
    const depois = () => editor(alvo, voltar);
    alvo.replaceChildren(formAdulto({ t, adulto, loja, aoCancelar: voltar, aoOk: () => (loja.temPin() ? depois() : alvo.replaceChildren(formCriarPin({ t, loja, aoOk: depois }))) }));
    if (alvo === corpo) area.scrollIntoView({ block: 'nearest' });
  }

  function editor(alvo, fechar) {
    const lista = el('ul', { class: 'perfis-editor', role: 'list' });
    for (const p of loja.perfis()) {
      const detalhes = [t(`perfis.faixa.${p.faixa}`), rotuloLimite(t, p.limiteMin), p.dormir ? t('perfis.dormeAs', { hora: p.dormir }) : t('perfis.semDormir')].join(', ');
      const ed = el('button', { class: 'botao', type: 'button' }, t('perfis.editar'));
      const rm = el('button', { class: 'botao botao-leve', type: 'button' }, t('perfis.remover'));
      ed.setAttribute('aria-label', t('perfis.editarTitulo', { nome: p.nome })); rm.setAttribute('aria-label', t('perfis.removerRotulo', { nome: p.nome }));
      ed.addEventListener('click', () => alvo.replaceChildren(formPerfil({ t, perfil: p, aoCancelar: () => editor(alvo, fechar), aoSalvar: (n) => { loja.salvarPerfil(n); if (perfil?.id === n.id) location.reload(); else editor(alvo, fechar); } })));
      rm.addEventListener('click', () => { loja.removerPerfil(p.id); if (perfil?.id === p.id) location.reload(); else editor(alvo, fechar); });
      lista.append(el('li', { class: 'perfis-item' }, avatar(p.avatar), el('div', { class: 'perfis-item-texto' }, el('strong', {}, p.nome), el('span', {}, detalhes)), el('div', { class: 'perfis-item-acoes' }, ed, rm)));
    }
    const acoes = el('div', { class: 'portao-acoes perfis-editor-acoes' });
    if (loja.perfis().length < MAX_PERFIS) {
      const novo = el('button', { class: 'botao botao-forte', type: 'button' }, t('perfis.novo'));
      novo.addEventListener('click', () => alvo.replaceChildren(formPerfil({ t, aoCancelar: () => editor(alvo, fechar), aoSalvar: (n) => { loja.salvarPerfil(n); editor(alvo, fechar); } })));
      acoes.append(novo);
    } else acoes.append(el('p', { class: 'dica' }, t('perfis.maximo', { n: MAX_PERFIS })));
    if (perfil) { const tr = el('button', { class: 'botao', type: 'button' }, t('perfis.trocar')); tr.addEventListener('click', () => { loja.desativar(); location.reload(); }); acoes.append(tr); }
    const ok = el('button', { class: 'botao', type: 'button' }, t('perfis.fechar'));
    ok.addEventListener('click', () => { if (!perfil && loja.perfis().length) location.reload(); else fechar(); });
    acoes.append(ok);
    alvo.replaceChildren(el('h3', {}, t('perfis.editorTitulo')), loja.perfis().length ? lista : el('p', { class: 'dica' }, t('perfis.nenhum')), acoes);
    alvo.querySelector('button')?.focus({ preventScroll: true });
  }

  // ---------- perfil ativo no topo do guia kids ----------
  if (perfil && atalhos) {
    const chip = el('button', { id: 'perfil-atual', class: 'botao perfis-chip', type: 'button' }, avatar(perfil.avatar), el('span', {}, perfil.nome));
    chip.setAttribute('aria-label', t('perfis.chip', { nome: perfil.nome }));
    chip.addEventListener('click', () => abrirPais());
    atalhos.prepend(chip);
  }

  const precisaEscolher = !perfil && loja.perfis().length > 0;
  if (precisaEscolher) escolher();
  else if (perfil) { verificar(); setInterval(verificar, MARCAR_MS); }

  return {
    perfil, adulto, loja,
    parado: () => parado,
    aoEstado(st) { if (!perfil || parado) return; if (st === TOCANDO) relogio.tocar(perfil.id); else relogio.pausar(); },
  };
}
