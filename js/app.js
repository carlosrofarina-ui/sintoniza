import { pontoAtual } from './agenda.js';
import { carregarGrade } from './cache.js';
import { CONFIG_PADRAO } from './config.js';
import { escolherIdioma, traduzir, carregarDicionario } from './i18n.js';
import { Favoritos } from './favoritos.js';
import { CARTOES_CAA, filtrarCanaisKids, novoDesafio, conferirPortao, falar } from './kids.js';
import { Player } from './player.js';
import { renderGuia } from './epg.js';
import { montarAnuncios } from './anuncios.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const modoKids = params.get('modo') === 'kids';
const idioma = escolherIdioma(location.search, navigator.languages ?? []);
const raiz = document.documentElement;
const favs = new Favoritos();

let dic = {}, reserva = {};
const t = (k, v) => traduzir(dic, k, v, reserva);

const estado = { grade: null, canais: [], atual: null, filtro: 'todos', epocaMs: 0, timerFim: 0 };
let player;

const fmt = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return (h ? `${h}:` : '') + `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
const hora = (ms) => new Date(ms).toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' });
const aviso = (msg) => { $('aviso').textContent = msg; };

function traduzirPagina() {
  raiz.lang = idioma;
  document.title = t('meta.titulo');
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.i18nAria)));
}

async function carregarConfig() {
  try { const r = await fetch('config.json', { cache: 'no-cache' }); if (r.ok) { const c = await r.json(); return { ...CONFIG_PADRAO, ...c, ads: { ...CONFIG_PADRAO.ads, ...c.ads } }; } } catch { /* usa padrão */ }
  return CONFIG_PADRAO;
}

function canalPorId(id) { return estado.canais.find((c) => c.id === id) ?? estado.canais[0]; }

function sintonizar(id) {
  const c = canalPorId(id);
  estado.atual = c;
  const p = pontoAtual(c, estado.epocaMs, Date.now());
  if (!p) return;
  estado.ponto = p;
  player.tocar(p.episodio.videoId, p.startSeconds).catch(() => aviso(t('player.erroGrade')));
  const url = new URL(location.href); url.searchParams.set('canal', c.id); history.replaceState(null, '', url);
  $('canal-numero').textContent = t('player.canal', { numero: c.numero });
  $('canal-nome').textContent = c.nome;
  $('ep-titulo').textContent = p.episodio.titulo;
  $('ep-criador').textContent = t('player.por', { criador: p.episodio.canal });
  $('ep-seguir').textContent = t('player.aSeguir', { hora: hora(p.inicioMs + p.episodio.duracao * 1000), titulo: p.proximo.titulo });
  const fav = favs.tem(c.id);
  $('fav').setAttribute('aria-pressed', String(fav));
  $('fav').setAttribute('aria-label', t(fav ? 'player.desfavoritar' : 'player.favoritar', { canal: c.nome }));
  document.querySelectorAll('.dial-botao').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === c.id)));
  document.querySelector(`.dial-botao[data-id="${c.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  aviso('');
  desenharGuia();
}

function passo(delta) {
  const i = estado.canais.indexOf(estado.atual);
  sintonizar(estado.canais[(i + delta + estado.canais.length) % estado.canais.length].id);
}

function tique() {
  const p = estado.ponto; if (!p) return;
  const decorrido = (Date.now() - p.inicioMs) / 1000;
  if (decorrido >= p.episodio.duracao) { sintonizar(estado.atual.id); return; }
  $('ep-tempo').textContent = `${fmt(decorrido)} / ${fmt(p.episodio.duracao)}`;
  $('ep-restam').textContent = t('player.restam', { min: Math.ceil((p.episodio.duracao - decorrido) / 60) });
  $('barra').style.width = `${(decorrido / p.episodio.duracao) * 100}%`;
  if (estado.timerFim && Date.now() >= estado.timerFim) {
    estado.timerFim = 0; $('timer').value = '0'; player.parar(); aviso(t('timer.desligada'));
  }
}

function desenharDial() {
  const ol = $('dial-lista'); ol.replaceChildren();
  for (const c of estado.canais) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dial-botao'; b.dataset.id = c.id;
    const n = document.createElement('span'); n.className = 'numero'; n.textContent = c.numero;
    const s = document.createElement('small'); s.textContent = c.nome;
    b.append(n, s);
    b.addEventListener('click', () => sintonizar(c.id));
    const li = document.createElement('li'); li.append(b); ol.append(li);
  }
}

function desenharFiltros() {
  const box = $('filtros'); box.replaceChildren();
  const cats = [...new Set(estado.canais.map((c) => c.categoria))];
  const opcoes = [['todos', t('guia.todos')], ...(modoKids ? [] : cats.map((c) => [c, t(`categorias.${c}`)])), ['favoritos', t('guia.favoritos')]];
  for (const [id, rotulo] of opcoes) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'botao'; b.textContent = rotulo;
    b.setAttribute('aria-pressed', String(estado.filtro === id));
    b.addEventListener('click', () => { estado.filtro = id; desenharFiltros(); desenharGuia(); });
    box.append(b);
  }
}

function desenharGuia() {
  const f = estado.filtro;
  const canais = estado.canais.filter((c) => f === 'todos' || (f === 'favoritos' ? favs.tem(c.id) : c.categoria === f));
  renderGuia($('guia-grade'), { canais, epocaMs: estado.epocaMs, agoraMs: Date.now(), atualId: estado.atual?.id, idioma, t, aoEscolher: (id) => { sintonizar(id); $('ep-titulo').scrollIntoView({ block: 'center' }); } });
}

function montarKids() {
  $('kids-painel').hidden = false; $('link-kids').hidden = true; $('sair-kids').hidden = false;
  document.querySelector('.marca-nome').hidden = true; document.querySelector('.marca-kids').hidden = false;
  const ul = $('prancha'); ul.replaceChildren();
  for (const c of CARTOES_CAA) {
    const [rotulo, frase] = [t(`kids.cartoes.${c.id}.0`), t(`kids.cartoes.${c.id}.1`)];
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cartao';
    const e = document.createElement('span'); e.className = 'emoji'; e.setAttribute('aria-hidden', 'true'); e.textContent = c.emoji;
    const r = document.createElement('span'); r.textContent = rotulo;
    b.append(e, r);
    if (frase !== rotulo) { const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = `: ${frase}`; b.append(sr); }
    b.addEventListener('click', () => { if (!falar(frase, idioma)) aviso(frase); });
    const li = document.createElement('li'); li.append(b); ul.append(li);
  }
  const conf = $('conforto');
  conf.checked = localStorage.getItem('sintoniza:conforto') !== '0';
  const aplicar = () => { raiz.classList.toggle('conforto', conf.checked); player.limitarVolume(conf.checked ? 40 : 100); localStorage.setItem('sintoniza:conforto', conf.checked ? '1' : '0'); };
  conf.addEventListener('change', aplicar); aplicar();

  const dlg = $('portao'); let desafio;
  $('sair-kids').addEventListener('click', () => {
    desafio = novoDesafio(); $('portao-pergunta').textContent = t('kids.portaoPergunta', desafio);
    $('portao-erro').textContent = ''; $('portao-resposta').value = ''; dlg.showModal();
  });
  $('portao-cancelar').addEventListener('click', () => dlg.close());
  $('portao-form').addEventListener('submit', (ev) => {
    if (conferirPortao(desafio, $('portao-resposta').value)) { location.href = './'; }
    else { ev.preventDefault(); $('portao-erro').textContent = t('kids.portaoErro'); }
  });
}

function ligarControles() {
  $('ch-menos').addEventListener('click', () => passo(-1));
  $('ch-mais').addEventListener('click', () => passo(1));
  $('sync').addEventListener('click', () => { sintonizar(estado.atual.id); aviso(t('player.sincronizado')); });
  $('som').addEventListener('click', () => { const on = player.alternarSom(); $('som').setAttribute('aria-pressed', String(on)); $('som').textContent = t(on ? 'player.semSom' : 'player.som'); });
  $('fav').addEventListener('click', () => { favs.alternar(estado.atual.id); sintonizar(estado.atual.id); });
  $('compartilhar').addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); aviso(t('player.copiado')); } catch { aviso(location.href); } });
  $('timer').addEventListener('change', (e) => { const n = Number(e.target.value); estado.timerFim = n ? Date.now() + n * 60_000 : 0; aviso(n ? t('timer.ativo', { n }) : ''); });
  $('idioma').value = idioma;
  $('idioma').addEventListener('change', (e) => { const u = new URL(location.href); u.searchParams.set('lang', e.target.value); location.href = u; });
  const btnTema = $('tema');
  const escuroAtual = () => (raiz.dataset.tema ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro')) === 'escuro';
  const rotular = () => { btnTema.setAttribute('aria-pressed', String(escuroAtual())); btnTema.setAttribute('aria-label', t(escuroAtual() ? 'nav.temaClaro' : 'nav.temaEscuro')); };
  btnTema.addEventListener('click', () => { const novo = escuroAtual() ? 'claro' : 'escuro'; raiz.dataset.tema = novo; localStorage.setItem('sintoniza:tema', novo); rotular(); });
  rotular();
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea, dialog')) return;
    if (e.key === 'PageUp') passo(1); else if (e.key === 'PageDown') passo(-1);
  });
}

async function iniciar() {
  [dic, reserva] = await Promise.all([carregarDicionario(idioma), idioma === 'pt-BR' ? {} : carregarDicionario('pt-BR')]);
  traduzirPagina();
  const config = await carregarConfig();
  player = new Player($('player'), {
    aoTerminar: () => sintonizar(estado.atual.id),
    aoErro: () => { aviso(t('player.erroVideo')); const e = estado.ponto.episodio; e.embeddable = false; sintonizar(estado.atual.id); },
  });
  ligarControles();
  try { estado.grade = await carregarGrade(config.grade); }
  catch { $('player').replaceChildren(Object.assign(document.createElement('p'), { className: 'player-msg', textContent: t('player.erroGrade') })); return; }
  estado.epocaMs = Date.parse(estado.grade.epoca);
  estado.canais = (modoKids ? filtrarCanaisKids(estado.grade.canais) : estado.grade.canais).slice().sort((a, b) => a.numero - b.numero);
  montarAnuncios(config, modoKids, t);
  if (modoKids) montarKids();
  desenharDial(); desenharFiltros();
  sintonizar(params.get('canal') ?? estado.canais[0].id);
  setInterval(tique, 1000); tique();
  setInterval(desenharGuia, 60_000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

iniciar();
