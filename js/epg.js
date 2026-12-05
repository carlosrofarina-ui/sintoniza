import { programacao } from './agenda.js';

const hora = (ms, idioma) => new Date(ms).toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' });
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };

/** Renderiza o guia: um bloco por canal com as próximas `horas` de programação. */
export function renderGuia(alvo, { canais, epocaMs, agoraMs, atualId, idioma, t, aoEscolher, horas = 3 }) {
  alvo.replaceChildren();
  if (!canais.length) { alvo.append(el('p', { className: 'guia-vazio', textContent: t('guia.semFavoritos') })); return; }
  const fimJanela = agoraMs + horas * 3600_000;
  for (const c of canais) {
    const blocos = programacao(c, epocaMs, agoraMs, fimJanela);
    const art = el('article', { className: 'guia-canal' + (c.id === atualId ? ' atual' : '') });
    art.setAttribute('aria-labelledby', `g-${c.id}`);
    const h3 = el('h3', { id: `g-${c.id}` }, el('span', { className: 'numero', textContent: c.numero }), c.nome);
    const btn = el('button', { className: 'botao', type: 'button', textContent: t('guia.assistirCurto') });
    btn.setAttribute('aria-label', t('guia.assistir', { canal: `${c.numero} ${c.nome}` }));
    if (c.id === atualId) btn.setAttribute('aria-current', 'true');
    btn.addEventListener('click', () => aoEscolher(c.id));
    const ol = el('ol', { className: 'blocos', tabIndex: 0 });
    ol.setAttribute('aria-label', t('guia.programacaoDe', { canal: c.nome }));
    blocos.forEach((b, i) => {
      const li = el('li', { className: 'bloco' + (i === 0 ? ' agora' : '') },
        el('time', { dateTime: new Date(b.inicio).toISOString(), textContent: i === 0 ? t('guia.agoraAte', { hora: hora(b.fim, idioma) }) : hora(b.inicio, idioma) }),
        el('span', { className: 'titulo', textContent: b.episodio.titulo }));
      li.style.setProperty('--min', String(Math.round(b.episodio.duracao / 60)));
      ol.append(li);
    });
    art.append(el('div', { className: 'guia-canal-topo' }, h3, btn), ol);
    alvo.append(art);
  }
}
