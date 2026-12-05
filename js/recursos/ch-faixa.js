// recurso:ch-faixa — CH−/CH+ grandes na faixa da TV, logo abaixo do vídeo (nunca sobre o iframe),
// com número/nome do canal vizinho; contêiner .faixa-acoes para botões de outros recursos
// (modo cinema, trava infantil); e a preferência de legenda (desligada por padrão, no idioma da interface).
//
// Integração (js/app.js): montarChFaixa({ t }) uma vez, depois do zapping; chFaixa.atualizar(canais, atual)
// a cada sintonizar(). Os botões #ch-menos/#ch-mais existentes são MOVIDOS para cá (mesmos ids e listeners).

export const CHAVE_LEGENDAS = 'sintoniza:legendas';

export function vizinhos(canais, atual) {
  const n = canais?.length ?? 0;
  if (n < 2) return { anterior: null, proximo: null };
  const i = canais.findIndex((c) => c.id === atual?.id);
  if (i === -1) return { anterior: canais[n - 1], proximo: canais[0] };
  return { anterior: canais[(i - 1 + n) % n], proximo: canais[(i + 1) % n] };
}

/** playerVars do YouTube: interface e legenda no idioma do site; legenda só carrega se o usuário ligou. */
export function varsLegenda(idioma, ligada = false) {
  return { hl: idioma, cc_lang_pref: idioma.split('-')[0], cc_load_policy: ligada ? 1 : 0 };
}

export function lerLegendas(st) { try { return st?.getItem(CHAVE_LEGENDAS) === '1'; } catch { return false; } }
export function gravarLegendas(st, ligada) { try { st?.setItem(CHAVE_LEGENDAS, ligada ? '1' : '0'); } catch { /* storage bloqueado */ } }

const SETA = { '-1': 'M15 5l-7 7 7 7', '1': 'M9 5l7 7-7 7' };
function icone(d) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); s.append(p); return s;
}
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function montarChFaixa({ t }) {
  const faixa = document.querySelector('.faixa-tv');
  const menos = document.getElementById('ch-menos'), mais = document.getElementById('ch-mais');
  if (!faixa || !menos || !mais) return { atualizar() {} };
  faixa.classList.add('com-ch');

  const montar = (b, delta) => {
    b.className = `botao ch-faixa ch-faixa-${delta < 0 ? 'menos' : 'mais'}`;
    const num = el('span', 'ch-faixa-num'), nome = el('span', 'ch-faixa-nome');
    const txt = el('span', 'ch-faixa-txt'); txt.append(el('span', 'ch-faixa-rot', delta < 0 ? 'CH −' : 'CH +'), num, nome);
    txt.setAttribute('aria-hidden', 'true');
    b.replaceChildren(icone(SETA[delta]), txt);
    if (delta > 0) b.append(b.firstChild); // seta à direita no CH+
    return { num, nome };
  };
  const partes = { menos: montar(menos, -1), mais: montar(mais, 1) };
  // [CH−] [meio: selo ao vivo + OSD do zapping] [ações] [CH+] — CH± nas pontas, colados ao vídeo.
  // O OSD vai para o meio para nunca cobrir os botões.
  const meio = el('div', 'faixa-meio'); meio.append(...faixa.childNodes);
  // Contêiner de ações da faixa (modo cinema, trava infantil…): B e C fazem acoes.append(botão).
  const acoes = el('div', 'faixa-acoes'); acoes.setAttribute('role', 'group'); acoes.setAttribute('aria-label', t('chFaixa.acoes'));
  faixa.append(menos, meio, acoes, mais);

  // "Ao vivo" aparecia duas vezes: o selo da faixa fica; o botão de sincronizar vira ícone.
  const sync = document.getElementById('sync');
  if (sync) { sync.classList.add('sync-icone'); sync.prepend(icone('M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5')); }

  const rotular = (b, p, c, chave) => {
    p.num.textContent = c ? String(c.numero) : ''; p.nome.textContent = c?.nome ?? '';
    b.setAttribute('aria-label', c ? t(chave, { numero: c.numero, nome: c.nome }) : t(chave === 'chFaixa.anterior' ? 'player.anterior' : 'player.proximo'));
    b.title = c ? `${c.numero} · ${c.nome}` : '';
  };
  return {
    acoes,
    atualizar(canais, atual) {
      const v = vizinhos(canais, atual);
      rotular(menos, partes.menos, v.anterior, 'chFaixa.anterior');
      rotular(mais, partes.mais, v.proximo, 'chFaixa.proximo');
    },
  };
}
