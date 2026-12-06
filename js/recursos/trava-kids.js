// recurso:trava-kids — "bloquear toque" no modo kids, compatível com as políticas do YouTube.
// NADA é colocado sobre o iframe (nem camada transparente) e os controles do player não são
// escondidos: a trava deixa `inert` tudo o que está EM VOLTA do player (botões, guia, links, rolagem)
// e, se o vídeo for pausado com a trava ativa, retoma com playVideo() após ~1 s. Destravar exige gesto
// de adulto: segurar o cadeado por 3 s (anel de progresso) ou responder a conta do portão parental.
// Ver docs/conformidade-youtube.md. Montado só no modo kids (js/app.js).
import { novoDesafio, conferirPortao } from '../kids.js';

export const SEGURAR_MS = 3000;
export const RETOMAR_MS = 1000;
export const ESTADO = { TERMINADO: 0, TOCANDO: 1, PAUSADO: 2 }; // YT.PlayerState

/** Com a trava ativa, só estas teclas passam: trocam de canal (lista kids, em ciclo). Números seguem bloqueados. */
export const teclaCanalTrava = (key) => ({ ArrowUp: 1, PageUp: 1, ArrowDown: -1, PageDown: -1 })[key] ?? 0;

export const progressoSegurar = (inicio, agora, dur = SEGURAR_MS) => Math.min(1, Math.max(0, (agora - inicio) / dur));

/** Retoma o vídeo pausado enquanto a trava está ativa. Fim do vídeo/sair do ar: a programação segue. */
export class Retomador {
  constructor({ retomar, travado, atrasoMs = RETOMAR_MS, agendar = (fn, ms) => setTimeout(fn, ms), cancelar = (id) => clearTimeout(id) }) {
    Object.assign(this, { retomar, travado, atrasoMs, agendar, cancelar }); this.timer = null;
  }
  aoEstado(estado) {
    if (this.timer !== null) { this.cancelar(this.timer); this.timer = null; }
    if (estado !== ESTADO.PAUSADO || !this.travado()) return;
    this.timer = this.agendar(() => { this.timer = null; if (this.travado()) this.retomar(); }, this.atrasoMs);
  }
}

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, at) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
const el = (tag, at = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); e.append(...filhos); return e; };

function iconeCadeado() {
  const s = svg('svg', { viewBox: '0 0 36 36', 'aria-hidden': 'true', focusable: 'false', class: 'trava-ico' });
  s.append(svg('circle', { class: 'trava-anel-fundo', cx: 18, cy: 18, r: 16 }), svg('circle', { class: 'trava-anel', cx: 18, cy: 18, r: 16, pathLength: 100 }),
    svg('rect', { class: 'trava-corpo', x: 11.5, y: 16, width: 13, height: 10, rx: 2 }), svg('path', { class: 'trava-alca', d: 'M14 16v-3a4 4 0 0 1 8 0v3' }));
  return s;
}

/** Deixa inert tudo fora dos elementos de `manter` (e dos seus ancestrais). Devolve a função que desfaz. */
function inertizarEmVolta(manter) {
  const marcados = [];
  const vivo = (n) => manter.some((m) => n.contains(m));
  const fixos = new Set(manter);
  let nivel = new Set(manter.map((m) => m.parentElement));
  for (const m of manter) { let p = m.parentElement; while (p && p !== document.documentElement) { nivel.add(p); p = p.parentElement; } }
  for (const pai of nivel) for (const filho of pai.children) {
    if (fixos.has(filho) || vivo(filho) || filho.inert || ['SCRIPT', 'STYLE', 'LINK'].includes(filho.tagName)) continue;
    filho.inert = true; filho.classList.add('trava-fora'); marcados.push(filho);
  }
  return () => { for (const e of marcados) { e.inert = false; e.classList.remove('trava-fora'); } };
}

/**
 * CH−/CH+ (`chs`) continuam ativos com a trava: a criança troca de canal (só kids: estado.canais já é filtrado).
 * @param {object} o { t, player, chs ([#ch-menos, #ch-mais]), trocar(delta) → canal sintonizado, (com .retomar()), acoes (.faixa-acoes, onde fica o cadeado), barra (.barra-ctrl, onde abrem os diálogos), tela (.tela-video), aviso(msg),
 *   aoMudar(ativo) — no app Android fixa/solta a tela (js/nativo/trava-tela.js); no navegador não é passado }
 * @returns {{ aoEstado(estado:number):void, travado():boolean }}
 */
export function montarTravaKids({ t, player, acoes: faixaAcoes, barra, tela, aviso = () => {}, chs = [], trocar = null, atual = () => null, aoMudar = () => {}, adulto = null }) {
  // recurso:perfis-kids: com PIN dos pais, "destravar" pede o PIN; sem `adulto`, a conta de sempre
  adulto = adulto ?? (() => { let d; return { temPin: () => false, pergunta: () => { d = novoDesafio(); return t('kids.portaoPergunta', d); }, conferir: async (v) => ({ ok: conferirPortao(d, v), erro: t('kids.portaoErro') }) }; })();
  chs = chs.filter(Boolean);
  let ativo = false, engolirClique = false, desfazer = null, raf = 0, inicio = 0;
  const raiz = document.documentElement;
  const retomador = new Retomador({ retomar: () => player.retomar(), travado: () => ativo });

  const grupo = el('div', { class: 'trava-acoes', role: 'group', 'aria-label': t('trava.grupo') });
  const botao = el('button', { id: 'trava-kids', class: 'botao botao-icone trava-botao', type: 'button', 'aria-pressed': 'false', 'aria-label': t('trava.ativar') }, iconeCadeado());
  const conta = el('button', { class: 'botao trava-conta', type: 'button', hidden: '' }, t(adulto.temPin() ? 'trava.usarPin' : 'trava.usarConta'));
  const status = el('p', { class: 'sr', role: 'status', 'aria-live': 'polite' });
  grupo.append(botao, conta, status);
  (faixaAcoes ?? barra).append(grupo); // ponto de montagem: .faixa-acoes do recurso ch-faixa

  // Tela de ativação (dica: Fixar app / Acesso Guiado para travar o toque no próprio vídeo)
  const passos = (chave) => el('ol', {}, ...t(chave).split('|').map((p) => el('li', {}, p.trim())));
  const dlg = el('dialog', { class: 'portao trava-dlg', 'aria-labelledby': 'trava-titulo' });
  const form = el('form', { method: 'dialog' });
  form.append(el('h2', { id: 'trava-titulo' }, t('trava.titulo')), el('p', {}, t('trava.explica')),
    el('details', { class: 'trava-dica' }, el('summary', {}, t('trava.dicaTitulo')), el('p', {}, t('trava.dicaIntro')),
      el('h3', {}, 'Android — ' + t('trava.android')), passos('trava.passosAndroid'),
      el('h3', {}, 'iPhone/iPad — ' + t('trava.iphone')), passos('trava.passosIphone')));
  const acoes = el('div', { class: 'portao-acoes' });
  const cancelar = el('button', { class: 'botao', type: 'button' }, t('kids.cancelar'));
  const confirmar = el('button', { class: 'botao botao-forte', type: 'submit', value: 'travar' }, t('trava.confirmar'));
  acoes.append(cancelar, confirmar); form.append(acoes); dlg.append(form);
  // Destravar pela conta (mesmo portão parental do "Sair do modo kids", sem PIN novo)
  const dlgConta = el('dialog', { class: 'portao trava-dlg', 'aria-labelledby': 'trava-conta-titulo' });
  const formConta = el('form', { method: 'dialog' });
  const pergunta = el('label', { for: 'trava-resposta' });
  const resposta = el('input', { id: 'trava-resposta', inputmode: 'numeric', autocomplete: 'off', required: '' });
  const erro = el('p', { class: 'aviso', role: 'alert' });
  const acoesConta = el('div', { class: 'portao-acoes' });
  const cancelarConta = el('button', { class: 'botao', type: 'button' }, t('kids.cancelar'));
  acoesConta.append(cancelarConta, el('button', { class: 'botao botao-forte', type: 'submit' }, t('trava.destravar')));
  formConta.append(el('h2', { id: 'trava-conta-titulo' }, t('kids.portaoTitulo')), pergunta, resposta, erro, acoesConta); dlgConta.append(formConta);
  // Diálogos em linha, na barra abaixo do player (não-modais): um modal cobriria o iframe no celular.
  barra.append(dlg, dlgConta);
  const abrir = (d, foco) => { d.show(); barra.classList.add('trava-aberta'); (foco ?? d.querySelector('button, summary')).focus(); d.scrollIntoView({ block: 'nearest' }); };
  for (const d of [dlg, dlgConta]) {
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); d.close(); } });
    d.addEventListener('close', () => { if (!dlg.open && !dlgConta.open) barra.classList.remove('trava-aberta'); if (!ativo || d === dlgConta) botao.focus(); });
  }

  const anel = (p) => botao.style.setProperty('--trava-p', String(p));
  const parar = () => { cancelAnimationFrame(raf); raf = 0; anel(0); botao.classList.remove('segurando'); };
  const anunciar = (m) => { status.textContent = ''; requestAnimationFrame(() => { status.textContent = m; }); };
  const anunciarCanal = (c) => { if (c) anunciar(t('trava.canal', { numero: c.numero, nome: c.nome })); };
  const bloquearTeclas = (e) => {
    if (!ativo || e.key === 'Tab' || dlgConta.open) return;
    if ((e.key === ' ' || e.key === 'Enter') && (grupo.contains(e.target) || chs.some((c) => c.contains(e.target)))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = teclaCanalTrava(e.key);
    if (d && trocar && !e.repeat) anunciarCanal(trocar(d));
  };

  function travar() {
    ativo = true; raiz.classList.add('trava-ativa');
    tela.scrollIntoView({ block: 'start', behavior: 'auto' });
    desfazer = inertizarEmVolta([tela, grupo, dlgConta, ...chs]); dlg.close();
    botao.setAttribute('aria-pressed', 'true'); botao.setAttribute('aria-label', t('trava.segurar')); conta.hidden = false;
    window.addEventListener('keydown', bloquearTeclas, true);
    aoMudar(true); aviso(t('trava.ativada')); anunciar(t('trava.ativada'));
  }
  function destravar() {
    ativo = false; parar(); raiz.classList.remove('trava-ativa'); desfazer?.(); desfazer = null;
    botao.setAttribute('aria-pressed', 'false'); botao.setAttribute('aria-label', t('trava.ativar')); conta.hidden = true;
    window.removeEventListener('keydown', bloquearTeclas, true);
    retomador.aoEstado(-1); aoMudar(false); botao.focus(); aviso(t('trava.desativada')); anunciar(t('trava.desativada'));
  }
  function comecar() {
    if (!ativo || raf) return;
    inicio = performance.now(); botao.classList.add('segurando');
    const passo = (agora) => { const p = progressoSegurar(inicio, agora); anel(p); if (p >= 1) { parar(); engolirClique = true; setTimeout(() => { engolirClique = false; }, 600); destravar(); } else raf = requestAnimationFrame(passo); };
    raf = requestAnimationFrame(passo);
  }

  botao.addEventListener('click', () => { if (engolirClique) { engolirClique = false; return; } if (!ativo) abrir(dlg); else if (!raf) anunciar(t('trava.segurar')); });
  botao.addEventListener('pointerdown', (e) => { if (ativo) { e.preventDefault(); botao.setPointerCapture?.(e.pointerId); comecar(); } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) botao.addEventListener(ev, () => { if (ativo) parar(); });
  botao.addEventListener('contextmenu', (e) => { if (ativo) e.preventDefault(); });
  botao.addEventListener('keydown', (e) => { if (ativo && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) comecar(); } });
  botao.addEventListener('keyup', (e) => { if (ativo && (e.key === ' ' || e.key === 'Enter')) parar(); });
  for (const c of chs) c.addEventListener('click', () => { if (ativo) anunciarCanal(atual()); });
  cancelar.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { if (dlg.returnValue === 'travar') travar(); dlg.returnValue = ''; });
  conta.addEventListener('click', () => {
    pergunta.textContent = adulto.pergunta();
    if (adulto.temPin()) Object.assign(resposta, { type: 'password', maxLength: 4 }); else resposta.type = 'text';
    erro.textContent = ''; resposta.value = ''; abrir(dlgConta, resposta);
  });
  cancelarConta.addEventListener('click', () => dlgConta.close());
  formConta.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = await adulto.conferir(resposta.value);
    if (r.ok) { dlgConta.close(); destravar(); }
    else { erro.textContent = r.erro; resposta.value = ''; resposta.focus(); }
  });

  return { aoEstado: (s) => retomador.aoEstado(s), travado: () => ativo };
}
