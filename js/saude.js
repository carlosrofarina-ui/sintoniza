// Página de saúde dos canais: lê data/status.json (gerado por scripts/monitorar.py).
export const ESTADOS = ['ok', 'degradado', 'fora'];

export function linhasSaude(status) {
  return Object.entries(status?.canais ?? {}).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.numero - b.numero);
}

export function resumoSaude(status) {
  const r = { ok: 0, degradado: 0, fora: 0 };
  for (const l of linhasSaude(status)) if (l.estado in r) r[l.estado] += 1;
  return r;
}

const ROTULO = { ok: 'No ar', degradado: 'Degradado', fora: 'Fora do ar' };
export const MOTIVOS_FILTRO = { bloqueado: 'bloqueado pelo dono', palavra: 'palavra proibida', kidsNaoInfantil: 'não é infantil', kidsDuracao: 'longo demais p/ kids' };

/** Filtrados pela moderação de um canal, maiores primeiro: [{motivo, rotulo, n}]. */
export function filtradosCanal(l) {
  return Object.entries(l?.filtrados ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    .map(([motivo, n]) => ({ motivo, rotulo: MOTIVOS_FILTRO[motivo] ?? motivo, n }));
}

const LIVE = { no_ar: '24h ao vivo no ar', fora: 'Live fora do ar', 'n/a': '—' };
const quando = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

export function renderizar(status, doc = document) {
  const $ = (id) => doc.getElementById(id);
  const r = resumoSaude(status);
  for (const k of ESTADOS) $(`n-${k}`).textContent = String(r[k]);
  $('gerado').textContent = quando(status.geradoEm);
  const c = status.cota ?? {};
  $('cota').textContent = `${c.execucao ?? '—'} unidades na última execução · ~${c.estimadaDia ?? '—'}/dia`;
  if (status.ultimoErro) { $('erro').hidden = false; $('erro').textContent = `Última execução falhou em ${quando(status.ultimoErro.em)} (${status.ultimoErro.erro}); exibindo a última grade boa.`; }
  const corpo = $('linhas'); corpo.replaceChildren();
  for (const l of linhasSaude(status)) {
    const tr = el('tr', `estado-${l.estado}`);
    const th = el('th'); th.scope = 'row';
    const cab = el('span', 'col-canal'); cab.append(el('span', 'numero', String(l.numero)), el('span', 'saude-nome', l.nome));
    if (l.classificacao === '14') { const s = el('span', 'selo-14', '+14'); s.title = 'Não recomendado para menores de 14 anos'; cab.append(s); }
    th.append(cab);
    const est = el('td'); const pill = el('span', `pilula pilula-${l.estado}`, ROTULO[l.estado] ?? l.estado); est.append(pill);
    if (l.motivo) est.append(el('span', 'motivo', l.motivo));
    const horas = el('td', 'num', `${Number(l.horasDisponiveis ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 1 })} h`);
    const vids = el('td', 'num', `${l.videos ?? '—'}${l.videosRemovidos ? ` (−${l.videosRemovidos})` : ''}`);
    const live = el('td', l.live === 'no_ar' ? 'live-on' : '', LIVE[l.live] ?? l.live);
    const filt = el('td'); const fs = filtradosCanal(l);
    if (fs.length) { const ul = el('ul', 'filtrados'); for (const f of fs) { const li = el('li', 'filtrado'); li.append(el('strong', null, String(f.n)), ` ${f.rotulo}`); ul.append(li); } filt.append(ul); }
    else filt.textContent = '0';
    tr.append(th, est, horas, vids, filt, live, el('td', 'quando', quando(l.ultimaChecagem)));
    corpo.append(tr);
  }
}

if (typeof document !== 'undefined' && document.getElementById('linhas')) {
  // item 37: ?lang=es lê o status da grade em espanhol
  const arqStatus = new URLSearchParams(location.search).get('lang') === 'es' ? 'data/status-es.json' : 'data/status.json';
  fetch(arqStatus, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((s) => renderizar(s))
    .catch(() => { const e = document.getElementById('erro'); e.hidden = false; e.textContent = `Não foi possível ler ${arqStatus}.`; });
}
