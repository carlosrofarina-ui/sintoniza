// Página "Status dos canais": data/status.json (scripts/monitorar.py, a cada 6 h) + erros do player nas últimas
// 24 h (api/status-publico, agregado do coletor, sem dado pessoal). PT/ES, claro/escuro.
import { escolherIdioma, carregarDicionario, traduzir } from './i18n.js';
import { CHAVE_IDIOMA } from './grade-idioma.js';

export const ESTADOS = ['ok', 'instavel', 'fora'];
export const LIMIAR_INSTAVEL = 10; // erros do player em 24 h que tornam um canal "instável"

export function linhasSaude(status) {
  return Object.entries(status?.canais ?? {}).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.numero - b.numero);
}

/** Estado mostrado ao público: fora do ar > instável (monitor degradado ou muitos erros do player) > no ar. */
export function estadoPublico(l, erros24h) {
  if (l?.estado === 'fora') return 'fora';
  if (l?.estado === 'degradado' || (erros24h ?? 0) >= LIMIAR_INSTAVEL) return 'instavel';
  return 'ok';
}

export function resumoSaude(status, erros = {}) {
  const r = { ok: 0, instavel: 0, fora: 0 };
  for (const l of linhasSaude(status)) r[estadoPublico(l, erros[l.id])] += 1;
  return r;
}

export const MOTIVOS_FILTRO = { bloqueado: 'bloqueado pelo dono', palavra: 'palavra proibida', kidsNaoInfantil: 'não é infantil', kidsDuracao: 'longo demais p/ kids' };

/** Filtrados pela moderação de um canal, maiores primeiro: [{motivo, rotulo, n}]. */
export function filtradosCanal(l, rotulo = (m) => MOTIVOS_FILTRO[m] ?? m) {
  return Object.entries(l?.filtrados ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    .map(([motivo, n]) => ({ motivo, rotulo: rotulo(motivo), n }));
}

function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

export function renderizar(status, { t, idioma, erros = null, doc = document } = {}) {
  const $ = (id) => doc.getElementById(id);
  const num = (n, o) => Number(n).toLocaleString(idioma, o);
  const quando = (iso) => (iso ? new Date(iso).toLocaleString(idioma, { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const r = resumoSaude(status, erros ?? {});
  for (const k of ESTADOS) $(`n-${k}`).textContent = num(r[k]);
  $('gerado').textContent = quando(status.geradoEm);
  $('erros-fonte').textContent = erros ? t('saude.errosFonte', { limiar: LIMIAR_INSTAVEL }) : t('saude.errosIndisponivel');
  if (status.ultimoErro) { $('erro').hidden = false; $('erro').textContent = t('saude.falhaMonitor', { quando: quando(status.ultimoErro.em) }); }
  const corpo = $('linhas'); corpo.replaceChildren();
  for (const l of linhasSaude(status)) {
    const n = erros?.[l.id] ?? 0;
    const est = estadoPublico(l, erros?.[l.id]);
    const tr = el('tr', `estado-${est}`);
    const th = el('th'); th.scope = 'row';
    const cab = el('span', 'col-canal'); cab.append(el('span', 'numero', String(l.numero)), el('span', 'saude-nome', l.nome));
    if (l.classificacao === '14') { const s = el('span', 'selo-14', '+14'); s.title = t('saude.selo14'); cab.append(s); }
    th.append(cab);
    const tdEst = el('td'); tdEst.dataset.rotulo = t('saude.col.estado');
    tdEst.append(el('span', `pilula pilula-${est}`, t(`saude.estado.${est}`)));
    const motivo = l.estado === 'ok' && est === 'instavel' ? t('saude.motivoErros') : l.motivo;
    if (motivo) tdEst.append(el('span', 'motivo', motivo));
    const cel = (cls, txt, rot) => { const td = el('td', cls, txt); td.dataset.rotulo = t(`saude.col.${rot}`); return td; };
    const tdErros = cel(`num${n >= LIMIAR_INSTAVEL ? ' erros-alto' : ''}`, erros ? num(n) : '—', 'erros');
    const horas = cel('num', `${num(l.horasDisponiveis ?? 0, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`, 'programacao');
    const vids = cel('num', `${l.videos ?? '—'}${l.videosRemovidos ? ` (−${l.videosRemovidos})` : ''}`, 'videos');
    const filt = cel('', null, 'filtrados'); const fs = filtradosCanal(l, (m) => t(`saude.motivos.${m}`));
    if (fs.length) { const ul = el('ul', 'filtrados'); for (const f of fs) { const li = el('li', 'filtrado'); li.append(el('strong', null, num(f.n)), ` ${f.rotulo}`); ul.append(li); } filt.append(ul); }
    else filt.textContent = '0';
    const live = cel(l.live === 'no_ar' ? 'live-on' : '', t(`saude.live.${l.live === 'no_ar' || l.live === 'fora' ? l.live : 'na'}`), 'live');
    tr.append(th, tdEst, tdErros, horas, vids, filt, live, cel('quando', quando(l.ultimaChecagem), 'checagem'));
    corpo.append(tr);
  }
}

async function iniciar() {
  let salvo = null; try { salvo = localStorage.getItem(CHAVE_IDIOMA); } catch { /* sem storage */ }
  const idioma = escolherIdioma(location.search, navigator.languages ?? [], salvo); // ?lang > idioma escolhido no site > navegador
  const [dic, reserva] = await Promise.all([carregarDicionario(idioma), idioma === 'pt-BR' ? {} : carregarDicionario('pt-BR')]);
  const t = (k, v) => traduzir(dic, k, v, reserva);
  document.documentElement.lang = idioma;
  document.title = t('saude.tituloPagina');
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.i18nAria)));
  if (idioma !== 'pt-BR') document.querySelectorAll('a[href="./"]').forEach((a) => { a.href = `./?lang=${idioma}`; });
  const json = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const [st, pub] = await Promise.allSettled([json({ es: 'data/status-es.json', en: 'data/status-en.json' }[idioma] ?? 'data/status.json'), json('api/status-publico')]); // grades ES/EN têm status próprio (literais: app/scripts/copiar-site.mjs troca pelo servidor)
  if (st.status !== 'fulfilled') { const e = document.getElementById('erro'); e.hidden = false; e.textContent = t('saude.semStatus'); return; }
  const erros = pub.status === 'fulfilled' && pub.value && typeof pub.value.erros24h === 'object' ? pub.value.erros24h : null;
  renderizar(st.value, { t, idioma, erros });
  document.querySelector('.saude-palco')?.setAttribute('aria-busy', 'false');
}

if (typeof document !== 'undefined' && document.getElementById('linhas')) iniciar();
