// recurso:zapping — digitar o número do canal, OSD estilo TV, "Surpreenda-me" e
// "pessoas vendo agora" (ver ./audiencia.js). Não é montado no modo kids.
//
// Integração (js/app.js): montarZapping({...}) uma vez, antes do primeiro sintonizar,
// e zap.aoSintonizar(canal, ponto) a cada troca de canal. A transição visual de troca
// de canal é a "sintonia" da reestilização (js/movimento.js), já disparada por sintonizar().
import { obterAudiencia, INTERVALO_MS } from './audiencia.js';

export const ESPERA_DIGITOS_MS = 1500;
export const OSD_MS = 4000;
export const SEM_SINAL_MS = 1800;
const MAX_DIGITOS = 3;

export function canalPorNumero(canais, numero) {
  const n = Number(numero);
  if (String(numero ?? '') === '' || !Number.isInteger(n)) return null;
  return canais.find((c) => c.numero === n) ?? null;
}

// Sorteia um canal ≠ atual dentro da lista filtrada; se o filtro não tiver outra
// opção, usa todos os canais. null se não houver nenhuma alternativa.
export function sortearCanal(filtrados, todos, atualId, rand = Math.random) {
  let opcoes = filtrados.filter((c) => c.id !== atualId);
  if (!opcoes.length) opcoes = todos.filter((c) => c.id !== atualId);
  if (!opcoes.length) return null;
  return opcoes[Math.min(opcoes.length - 1, Math.floor(rand() * opcoes.length))];
}

/**
 * Botão "Surpreenda-me", junto de CH−/CH+: sintoniza um canal aleatório ≠ atual.
 * `obterCanais` é a lista ativa (idioma, Minha grade, kids → só canais kids); `obterFiltrados`, o filtro de categoria.
 */
export function montarSurpresa({ obterCanais, obterFiltrados = obterCanais, obterAtual, sintonizar, t, rand = Math.random }) {
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'zap-surpresa'; b.className = 'botao zap-surpresa';
  const dado = document.createElement('span'); dado.className = 'zap-dado'; dado.textContent = '⚄'; dado.setAttribute('aria-hidden', 'true');
  const txt = document.createElement('span'); txt.textContent = t('zapping.surpreenda');
  b.append(dado, txt);
  b.addEventListener('click', () => {
    const c = sortearCanal(obterFiltrados(), obterCanais(), obterAtual()?.id, rand);
    if (c) sintonizar(c.id);
  });
  document.getElementById('ch-mais')?.after(b);
  return b;
}

export class BufferNumerico {
  constructor({ esperaMs = ESPERA_DIGITOS_MS, aoMudar = () => {}, aoConfirmar, agendar = (fn, ms) => setTimeout(fn, ms), cancelar = (id) => clearTimeout(id) }) {
    Object.assign(this, { esperaMs, aoMudar, aoConfirmar, agendar, cancelar });
    this.valor = ''; this.timer = null;
  }
  digito(d) {
    if (this.timer !== null) this.cancelar(this.timer);
    this.valor += d; this.aoMudar(this.valor);
    if (this.valor.length >= MAX_DIGITOS) { this.confirmar(); return; }
    this.timer = this.agendar(() => this.confirmar(), this.esperaMs);
  }
  confirmar() {
    if (this.timer !== null) this.cancelar(this.timer);
    const v = this.valor; this.valor = ''; this.timer = null;
    if (v) this.aoConfirmar(v);
  }
}

const CAMPOS = 'input, select, textarea, dialog, [contenteditable=""], [contenteditable="true"]';
export const emCampoDeTexto = (alvo) => !!alvo?.closest?.(CAMPOS);

// Setas ↑/↓ só trocam de canal com o foco na área do player (#player-area) ou em tela cheia;
// no resto da página elas rolam normalmente (acessibilidade).
export function setasTrocamCanal(alvo, telaCheia = null) {
  if (emCampoDeTexto(alvo)) return false;
  if (telaCheia) return true;
  return !!alvo?.closest?.('#player-area');
}

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function montarZapping({ obterCanais, obterFiltrados, obterAtual, sintonizar, passo, t, idioma }) {
  const moldura = document.querySelector('.moldura');
  const hora = (ms) => new Date(ms).toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' });

  // OSD visual (aria-hidden: o app já anuncia a troca em #agora-passando); avisos em #zap-status.
  const osd = el('div', 'zap-osd'); osd.id = 'zap-osd'; osd.hidden = true; osd.setAttribute('aria-hidden', 'true');
  const num = el('p', 'zap-num'), corpo = el('div', 'zap-corpo');
  const nome = el('p', 'zap-nome'), prog = el('p', 'zap-prog'), trilho = el('div', 'zap-trilho'), barra = el('div', 'zap-barra');
  const seguir = el('p', 'zap-seguir'), aud = el('p', 'zap-aud');
  trilho.append(barra); corpo.append(nome, prog, trilho, seguir, aud); osd.append(num, corpo);
  (moldura.querySelector('.faixa-tv') ?? moldura).append(osd); // faixa abaixo do vídeo: nada sobre o iframe
  const status = el('p', 'sr'); status.id = 'zap-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  moldura.after(status);

  // "pessoas vendo agora" ao lado do selo "Ao vivo"
  const selo = document.querySelector('.selo-vivo');
  const audSelo = el('span', 'zap-aud-selo');
  selo?.append(audSelo);

  let ultimo = null, timerOsd = 0;
  const esconderDepois = (ms) => { clearTimeout(timerOsd); timerOsd = setTimeout(() => { osd.hidden = true; osd.className = 'zap-osd'; }, ms); };
  const audTexto = (id) => t('audiencia.vendo', { n: obterAudiencia(id, Date.now()) });

  function desenharOsd() {
    if (!ultimo) return;
    const { canal: c, ponto: p } = ultimo;
    osd.className = 'zap-osd';
    num.textContent = c.numero; nome.textContent = c.nome;
    prog.textContent = p?.episodio?.titulo ?? '';
    trilho.hidden = !p;
    if (p) {
      const fim = p.inicioMs + p.episodio.duracao * 1000;
      barra.style.width = `${Math.min(100, Math.max(0, ((Date.now() - p.inicioMs) / (fim - p.inicioMs)) * 100))}%`;
      seguir.textContent = p.proximo ? t('zapping.aSeguir', { hora: hora(fim), titulo: p.proximo.titulo }) : '';
    }
    aud.textContent = audTexto(c.id);
    osd.hidden = false;
    esconderDepois(OSD_MS);
  }
  function atualizarAudiencia() {
    const c = obterAtual(); if (!c) return;
    audSelo.textContent = audTexto(c.id);
    if (!osd.hidden && ultimo && !osd.classList.contains('digitando')) aud.textContent = audSelo.textContent;
  }
  setTimeout(() => { atualizarAudiencia(); setInterval(atualizarAudiencia, INTERVALO_MS); }, INTERVALO_MS - (Date.now() % INTERVALO_MS) + 50);

  const buffer = new BufferNumerico({
    aoMudar: (v) => {
      clearTimeout(timerOsd);
      osd.className = 'zap-osd digitando'; osd.hidden = false;
      num.textContent = v.padEnd(MAX_DIGITOS, '–');
      nome.textContent = t('zapping.digitando'); prog.textContent = ''; trilho.hidden = true; seguir.textContent = ''; aud.textContent = '';
    },
    aoConfirmar: (v) => {
      const c = canalPorNumero(obterCanais(), v);
      if (c) { status.textContent = ''; if (c.id === obterAtual()?.id) desenharOsd(); else { sintonizar(c.id); } return; }
      osd.className = 'zap-osd sem-sinal'; osd.hidden = false;
      num.textContent = v; nome.textContent = t('zapping.semSinal'); prog.textContent = t('zapping.semSinalDica', { numero: v });
      trilho.hidden = true; seguir.textContent = ''; aud.textContent = '';
      status.textContent = t('zapping.semSinalDica', { numero: v });
      esconderDepois(SEM_SINAL_MS);
    },
  });

  // "Surpreenda-me" é montado à parte (montarSurpresa), também no modo kids.

  // A moldura vira um alvo de foco para o zapping por setas (sem quebrar a rolagem da página).
  moldura.tabIndex = 0; moldura.setAttribute('role', 'group'); moldura.setAttribute('aria-label', t('zapping.areaPlayer'));

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[0-9]$/.test(e.key)) { if (!emCampoDeTexto(e.target)) { e.preventDefault(); buffer.digito(e.key); } }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && setasTrocamCanal(e.target, document.fullscreenElement)) {
      e.preventDefault(); passo(e.key === 'ArrowUp' ? 1 : -1);
    }
  });

  return {
    aoSintonizar(canal, ponto) {
      ultimo = { canal, ponto };
      atualizarAudiencia();
      desenharOsd();
    },
  };
}
