import { eh14, seloIdade } from './classificacao.js';
import { pontoAtual, pularFalhas, ERROS_PULAR } from './agenda.js';
import { criarResiliencia, ERRO_TRAVOU } from './resiliencia.js';
import { carregarGrade } from './cache.js';
import { resumoWidget } from './nativo/widget.js';

// Identificador do build (canary de cópia; scripts/detectar-copia.md). Em desenvolvimento (sem build) é 'dev'.
/* global __SINTONIZA_MARCA__ */
document.documentElement.dataset.sv = typeof __SINTONIZA_MARCA__ === 'string' ? __SINTONIZA_MARCA__ : 'dev';
import { CONFIG_PADRAO, canalInfantil } from './config.js';
import { baseCompartilhar, linkPrograma } from './compartilhar-texto.js'; // página do programa
import { gradeDoIdioma, chaveCacheGrade, CHAVE_IDIOMA } from './grade-idioma.js'; // item 37: grade por idioma
import { escolherIdioma, traduzir, carregarDicionario } from './i18n.js';
import { Favoritos } from './favoritos.js';
import { CARTOES_CAA, filtrarCanaisKids, falar } from './kids.js';
import { Player } from './player.js';
import { GuiaGrade } from './epg.js';
import { svgIcone } from './icones.js'; // ícones próprios das categorias
import { montarAnuncios, carregarConfigAnuncios } from './anuncios.js';
import { sintonia } from './movimento.js';
import { montarRecursos } from './recursos/index.js'; // recurso:foco-lembretes
import { montarZapping, montarSurpresa } from './recursos/zapping.js'; // recurso:zapping
import { montarChFaixa, lerLegendas, gravarLegendas } from './recursos/ch-faixa.js'; // recurso:ch-faixa
import { montarTravaKids } from './recursos/trava-kids.js'; // recurso:trava-kids
import { montarPerfisKids } from './recursos/perfis-kids.js'; // recurso:perfis-kids
import { canaisDoPerfil } from './perfis.js';
import { montarCinema } from './recursos/cinema.js'; // recurso:cinema
import { montarCompartilhar } from './recursos/compartilhar.js'; // recurso:compartilhar
import { montarNaTv } from './recursos/na-tv.js'; // recurso:na-tv
import { montarBusca } from './recursos/busca.js'; // recurso:busca
import { montarAppTV } from './recursos/app-tv.js'; // recurso:app-tv
import { CanalAnterior, ehTeclaAnterior } from './canal-anterior.js'; // canal anterior (2 últimos)
import { MinhaGrade, canaisDaGrade } from './minha-grade.js'; // recurso:minha-grade
import { montarMinhaGrade } from './recursos/minha-grade-ui.js'; // recurso:minha-grade
import { montarTimerDormir } from './timer-dormir.js'; // timer para dormir (pausa pela API, só nesta sessão)
import { vigiarAtualizacao } from './atualizacao.js';
import { montarNativo } from './nativo/index.js';
import { escolherCanalInicial, lerUltimo, gravarUltimo } from './continuar.js'; // nativo: app Android (no-op no navegador)
import { criarAudiencia } from './audiencia.js'; // audiência anônima (painel); respeita DNT/GPC

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const modoKids = params.get('modo') === 'kids';
const lerSalvo = () => { try { return localStorage.getItem(CHAVE_IDIOMA); } catch { return null; } };
const idioma = escolherIdioma(location.search, navigator.languages ?? [], lerSalvo());
const raiz = document.documentElement;
const favs = new Favoritos();
const minhaGrade = new MinhaGrade((() => { try { return localStorage; } catch { return null; } })(), idioma); // recurso:minha-grade (uma por idioma)

let dic = {}, reserva = {};
const t = (k, v) => traduzir(dic, k, v, reserva);

let configSite = CONFIG_PADRAO;
const estado = { grade: null, base: [], canais: [], atual: null, filtro: 'todos', epocaMs: 0 };
const historicoCanais = new CanalAnterior();
const falhas = new Set(); // vídeos que deram erro no IFrame nesta sessão
// pular sozinho: 3 pulos seguidos por canal → sem sinal; live reconecta 1x; travado 15 s sem tocar = falha
const resil = criarResiliencia({ aoTravar: () => falhaPlayer(ERRO_TRAVOU) });
let puloAutomatico = false;
let timer; // timer para dormir
let audiencia, nativo, player, guia, recursos, zap, anuncios, chFaixa, trava, perfisKids; // recurso:foco-lembretes (recursos), recurso:zapping (zap), recurso:ch-faixa (chFaixa), recurso:trava-kids (trava)

const fmt = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return (h ? `${h}:` : '') + `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
const hora = (ms) => new Date(ms).toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' });
const aviso = (msg) => { $('aviso').classList.remove('sr'); $('aviso').textContent = msg; };

function traduzirPagina() {
  raiz.lang = idioma;
  document.title = t('meta.titulo');
  if (idioma !== 'pt-BR') document.querySelectorAll(`[data-href-${idioma}]`).forEach((a) => { a.href = a.getAttribute(`data-href-${idioma}`); }); // páginas legais/status no idioma
  document.querySelector('meta[name=description]')?.setAttribute('content', t('meta.descricao'));
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.i18nAria)));
}

async function carregarConfig() {
  try { const r = await fetch('config.json', { cache: 'no-cache' }); if (r.ok) { const c = await r.json(); return { ...CONFIG_PADRAO, ...c }; } } catch { /* usa padrão */ }
  return CONFIG_PADRAO;
}

function canalPorId(id) { return estado.canais.find((c) => c.id === id) ?? estado.canais[0]; }

function sintonizar(id) {
  const c = canalPorId(id);
  timer?.acordar(); // com a TV "dormindo", só o espectador sintoniza (a ressincronização automática fica parada)
  if (estado.atual && estado.atual.id !== c.id) sintonia(document.querySelector('.tela-video'));
  if (estado.atual?.id !== c.id) audiencia?.sintonia(c.id);
  estado.atual = c;
  historicoCanais.registrar(c.id); atualizarVolta();
  if (!puloAutomatico) resil.zerar(c.id); // o espectador escolheu o canal: nova chance completa
  resil.desarmar();
  gravarUltimo(localStorage, c.id); // continuar de onde parou
  chFaixa?.atualizar(estado.canais, c); // recurso:ch-faixa
  anuncios?.aplicar(c);
  const agora = Date.now();
  const p = pularFalhas(c, pontoAtual(c, estado.epocaMs, agora), falhas, agora);
  semSinal(p ? null : c);
  estado.ponto = p;
  if (!p) return;
  // recurso:perfis-kids — com a tela "Quem vai assistir?"/"acabou o tempo" no lugar do vídeo, nada toca
  if (!perfisKids?.parado()) player.tocar(p.episodio.videoId, p.startSeconds).then(() => resil.armar(), () => aviso(t('player.erroGrade')));
  const url = new URL(location.href); url.searchParams.set('canal', c.id); history.replaceState(null, '', url);
  $('canal-numero').textContent = t('player.canal', { numero: c.numero });
  $('canal-nome').textContent = c.nome;
  $('ep-titulo').textContent = p.episodio.titulo;
  $('ep-criador').textContent = t('player.por', { criador: p.episodio.canal });
  $('barra-titulo').textContent = p.episodio.titulo;
  $('barra-criador').textContent = p.episodio.canal;
  $('barra-idade').hidden = $('canal-idade').hidden = !eh14(c);
  const anuncio = t('guia.agoraPassando', { numero: c.numero, nome: c.nome, titulo: p.episodio.titulo });
  if ($('agora-passando').textContent !== anuncio) $('agora-passando').textContent = anuncio;
  $('ep-seguir').textContent = p.live ? t('player.liveSeguir') : t('player.aSeguir', { hora: hora(p.inicioMs + p.episodio.duracao * 1000), titulo: p.proximo.titulo });
  atualizarFav();
  document.querySelectorAll('.dial-botao').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === c.id)));
  centrarNoDial(document.querySelector(`.dial-botao[data-id="${c.id}"]`));
  aviso('');
  guia?.definirAtual(c.id);
  zap?.aoSintonizar(c, p); // recurso:zapping
  nativo?.aoSintonizar(c.id); // nativo:voltar (canal anterior)
  gravarWidget();
}

/** nativo:widget — resumo do canal atual para o widget da tela inicial (só no app). */
function gravarWidget() {
  if (!nativo?.widget?.disponivel || !estado.atual) return;
  nativo.widget.gravar(resumoWidget(estado.atual, estado.epocaMs, Date.now()));
}

let avisoTimer;
/** Aviso discreto na faixa abaixo do vídeo (nunca sobre o iframe); some sozinho e vai também para a região de status. */
function avisoPlayer(msg) {
  const m = document.querySelector('.faixa-meio') ?? document.querySelector('.faixa-tv'); // recurso:ch-faixa: no centro, entre CH− e CH+
  let a = m.querySelector('.aviso-player');
  if (!a) { a = Object.assign(document.createElement('p'), { className: 'aviso-player' }); a.setAttribute('aria-hidden', 'true'); m.append(a); }
  a.textContent = msg; a.hidden = false; aviso(msg); $('aviso').classList.add('sr'); // um só aviso visível (o da faixa); #aviso fica só p/ leitor de tela
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => { a.hidden = true; }, 6000);
}

/** Painel "sem sinal" que SUBSTITUI o iframe (ocultado) quando nada do canal funciona; sugere outro canal. `null` restaura. */
function semSinal(c) {
  const m = document.querySelector('.tela-video');
  let o = m.querySelector('.sem-sinal-osd');
  m.classList.toggle('sem-sinal-on', !!c);
  if (!c) { if (o) o.hidden = true; return; }
  player.parar();
  const ok = (x) => x.id !== c.id && x.episodios.some((e) => !falhas.has(e.videoId));
  const i = estado.canais.indexOf(c);
  const sug = [...estado.canais.slice(i + 1), ...estado.canais.slice(0, i)].find(ok);
  if (!o) { o = document.createElement('div'); o.className = 'sem-sinal-osd'; m.append(o); }
  o.replaceChildren();
  const h = document.createElement('h3'); h.textContent = t('zapping.semSinal');
  const p = document.createElement('p'); p.textContent = t('player.canalFalhou', { numero: c.numero, nome: c.nome });
  o.append(h, p);
  if (sug) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'botao';
    b.textContent = t('player.sugerir', { numero: sug.numero, nome: sug.nome });
    b.addEventListener('click', () => sintonizar(sug.id));
    o.append(b);
  }
  o.hidden = false;
  aviso(`${t('zapping.semSinal')}. ${p.textContent}`);
}

/** Erro do IFrame: só os códigos de "não dá para exibir" contam como falha (os demais só vão para a medição). */
function aoErroPlayer(codigo) {
  if (ERROS_PULAR.has(codigo) || estado.ponto?.live) falhaPlayer(codigo);
  else audiencia?.erro(codigo);
}

/** Vídeo indisponível ou travado: pula para o próximo item do canal (o relógio da TV segue), até o limite. */
function falhaPlayer(codigo) {
  resil.desarmar();
  const c = estado.atual, p = estado.ponto;
  if (!c || !p || document.querySelector('.tela-video.sem-sinal-on')) return;
  audiencia?.erro(codigo, p.episodio.videoId);
  const acao = resil.falha(c.id, { live: !!p.live });
  puloAutomatico = true;
  try {
    if (acao === 'reconectar') { sintonizar(c.id); avisoPlayer(t('player.liveReconectando')); return; }
    if (acao === 'desistirLive') { c.live.falhou = true; sintonizar(c.id); if (estado.ponto) avisoPlayer(t('player.liveCaiu')); guia?.render(true); return; }
    if (acao === 'semSinal') { estado.ponto = null; semSinal(c); return; }
    falhas.add(p.episodio.videoId);
    sintonizar(c.id);
    if (estado.ponto?.pulado) avisoPlayer(t('player.pulando')); // sem sinal já tem seu próprio OSD
  } finally { puloAutomatico = false; }
}

/** Botão "Último canal": habilitado só quando o anterior está na lista ativa (Minha grade, kids). */
function atualizarVolta() {
  const b = $('canal-volta'); if (!b) return;
  const a = historicoCanais.anterior(estado.canais);
  b.disabled = !a;
  if (a) b.setAttribute('aria-label', t('player.voltarCanal', { numero: a.numero, nome: a.nome })); else b.removeAttribute('aria-label');
}
function voltarCanal() {
  const a = historicoCanais.anterior(estado.canais);
  if (a) sintonizar(a.id);
  return Boolean(a);
}

function atualizarFav() {
  const c = estado.atual; const fav = favs.tem(c.id);
  $('fav').setAttribute('aria-pressed', String(fav));
  $('fav').setAttribute('aria-label', t(fav ? 'player.desfavoritar' : 'player.favoritar', { canal: c.nome }));
}
function passo(delta) {
  const i = estado.canais.indexOf(estado.atual);
  sintonizar(estado.canais[(i + delta + estado.canais.length) % estado.canais.length].id);
}

function tique() {
  const p = estado.ponto; if (!p || timer?.dormindo()) return;
  const decorrido = (Date.now() - p.inicioMs) / 1000;
  if (p.live) {
    $('ep-tempo').textContent = t('guia.aoVivo24'); $('ep-restam').textContent = ''; $('barra').style.width = '100%';
    return;
  }
  if (decorrido >= p.episodio.duracao) { sintonizar(estado.atual.id); return; }
  $('ep-tempo').textContent = `${fmt(decorrido)} / ${fmt(p.episodio.duracao)}`;
  $('ep-restam').textContent = t('player.restam', { min: Math.ceil((p.episodio.duracao - decorrido) / 60) });
  $('barra').style.width = `${(decorrido / p.episodio.duracao) * 100}%`;
}

function desenharDial() {
  const ol = $('dial-lista'); ol.replaceChildren();
  for (const c of estado.canais) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dial-botao'; b.dataset.id = c.id;
    const n = document.createElement('span'); n.className = 'numero'; n.textContent = c.numero;
    const s = document.createElement('small'); s.textContent = c.nome;
    b.append(n, s);
    if (eh14(c)) { const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = `, ${t('classificacao.rotulo14')}`; s.append(' ', seloIdade(t), sr); }
    b.addEventListener('click', () => sintonizar(c.id));
    const li = document.createElement('li'); li.append(b); ol.append(li);
  }
}

function aplicarMinhaGrade() { // recurso:minha-grade
  const antes = estado.canais; estado.canais = canaisDaGrade(estado.base, minhaGrade);
  if (antes.length === estado.canais.length && antes.every((c, i) => c === estado.canais[i])) return;
  desenharDial(); desenharGuia();
  if (!estado.atual) return;
  if (!estado.canais.includes(estado.atual)) { sintonizar(estado.canais[0].id); return; }
  document.querySelectorAll('.dial-botao').forEach((d) => d.setAttribute('aria-current', String(d.dataset.id === estado.atual.id)));
  atualizarVolta();
  chFaixa?.atualizar(estado.canais, estado.atual); // CH± mostram os vizinhos dentro da grade
}

function desenharFiltros() {
  const box = $('filtros'); box.replaceChildren();
  const cats = [...new Set(estado.canais.map((c) => c.categoria))];
  const opcoes = [['todos', t('guia.todos')], ...(modoKids ? [] : cats.map((c) => [c, t(`categorias.${c}`)])), ['favoritos', t('guia.favoritos')]];
  for (const [id, rotulo] of opcoes) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'botao'; b.textContent = rotulo;
    if (!['todos', 'favoritos'].includes(id)) { b.dataset.cat = id; b.prepend(svgIcone(id)); }
    b.setAttribute('aria-pressed', String(estado.filtro === id));
    b.addEventListener('click', () => { estado.filtro = id; desenharFiltros(); desenharGuia(); });
    box.append(b);
  }
}

const canaisFiltrados = () => {
  const f = estado.filtro;
  return estado.canais.filter((c) => f === 'todos' || (f === 'favoritos' ? favs.tem(c.id) : c.categoria === f));
};
function desenharGuia() {
  const canais = canaisFiltrados();
  $('guia-contagem').textContent = t('guia.canais', { n: canais.length });
  guia.definirCanais(canais);
}
function alternarFavorito(id) {
  favs.alternar(id);
  if (id === estado.atual?.id) atualizarFav();
  guia.render(true);
  if (estado.filtro === 'favoritos') desenharGuia();
  sincronizarAvisosFavoritos();
}

// Aviso de favoritos (só no app Android, opt-in; nunca no modo kids). No navegador a chave não aparece.
const CHAVE_AVISO_FAV = 'sintoniza:avisoFavoritos';
const avisoFavLigado = () => { try { return localStorage.getItem(CHAVE_AVISO_FAV) === '1'; } catch { return false; } };
function sincronizarAvisosFavoritos() {
  if (modoKids || !nativo?.favoritos.disponivel || !estado.epocaMs) return;
  nativo.favoritos.sincronizar({ ligado: avisoFavLigado(), favoritos: favs.lista(), epocaMs: estado.epocaMs }).catch(() => {});
}
function montarAvisoFavoritos() {
  if (!nativo?.favoritos.disponivel) return;
  const caixa = document.createElement('div'); caixa.className = 'fav-aviso';
  const rotulo = document.createElement('label'); rotulo.className = 'fav-aviso-rotulo';
  const chave = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'fav-aviso', className: 'fav-aviso-chave', checked: avisoFavLigado() });
  chave.setAttribute('role', 'switch'); chave.setAttribute('aria-describedby', 'fav-aviso-nota');
  const texto = Object.assign(document.createElement('span'), { textContent: t('favAviso.chave') });
  const nota = Object.assign(document.createElement('p'), { id: 'fav-aviso-nota', className: 'fav-aviso-nota', textContent: t('favAviso.nota') });
  rotulo.append(chave, texto); caixa.append(rotulo, nota);
  $('filtros').after(caixa);
  chave.addEventListener('change', async () => {
    if (chave.checked && !(await nativo.favoritos.pedirPermissao())) { chave.checked = false; aviso(t('favAviso.semPermissao')); return; }
    try { localStorage.setItem(CHAVE_AVISO_FAV, chave.checked ? '1' : '0'); } catch { /* ignora */ }
    aviso(t(chave.checked ? 'favAviso.ligado' : 'favAviso.desligado'));
    sincronizarAvisosFavoritos();
  });
  sincronizarAvisosFavoritos();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sincronizarAvisosFavoritos(); gravarWidget(); } });
}
function desenharDias() {
  const box = $('guia-dias'); box.replaceChildren();
  guia.dias.forEach((d, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'botao aba-dia'; b.textContent = d.rotulo;
    b.setAttribute('aria-pressed', String(guia.dia === i));
    b.addEventListener('click', () => { guia.irPara(i, i === 0 ? Date.now() : null); desenharDias(); });
    box.append(b);
  });
}
function mostrarDetalhe(d) {
  const box = $('guia-detalhe'); box.replaceChildren();
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; e.textContent = txt; return e; };
  const fechar = document.createElement('button');
  fechar.type = 'button'; fechar.className = 'botao botao-leve botao-icone detalhe-fechar';
  fechar.setAttribute('aria-label', t('guia.fecharDetalhe')); fechar.textContent = '×';
  box.dataset.voltarPara = d.voltarPara ?? ''; // recurso:busca — fechar devolve o foco a quem abriu
  fechar.addEventListener('click', () => { box.replaceChildren(); if (d.voltarPara) $(d.voltarPara)?.focus(); });
  box.append(mk('p', 'detalhe-canal', d.canal), mk('p', 'detalhe-quando', d.quando), mk('p', 'detalhe-titulo', d.titulo),
    mk('p', 'detalhe-criador', d.criador), mk('p', 'detalhe-nota', t(d.futuro ? 'guia.detalheFuturo' : 'guia.detalhePassado')), fechar);
  recursos?.aoDetalhe(d, box); // recurso:foco-lembretes
  if (!modoKids && d.videoId) fechar.before(botaoCompartilharPrograma(d)); // página estática /p/<videoId>/ (fora do kids)
}
function botaoCompartilharPrograma(d) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'botao detalhe-compartilhar';
  b.textContent = t('guia.compartilharPrograma');
  b.addEventListener('click', async () => {
    const url = linkPrograma(baseCompartilhar(configSite, location.origin) ?? location.origin, d.videoId, idioma);
    try {
      if (navigator.share) { await navigator.share({ title: d.titulo, url }); return; }
      await navigator.clipboard.writeText(url); aviso(t('guia.linkProgramaCopiado'));
    } catch (e) { if (e?.name !== 'AbortError') aviso(t('guia.linkPrograma', { url })); }
  });
  return b;
}
function montarGuia() {
  guia = new GuiaGrade($('guia-corpo'), {
    epocaMs: estado.epocaMs, idioma, t, favs, centralizarAgora: raiz.classList.contains('modo-tv'), // recurso:app-tv
    aoSintonizar: (id) => { $('guia-detalhe').replaceChildren(); sintonizar(id); },
    aoFavoritar: alternarFavorito,
    aoDetalhe: mostrarDetalhe,
  });
  $('guia-voltar').addEventListener('click', () => guia.deslocar(-30));
  $('guia-avancar').addEventListener('click', () => guia.deslocar(30));
  $('guia-agora').addEventListener('click', () => { guia.agoraJa(); desenharDias(); });
  const alt = $('guia-alternar');
  alt.addEventListener('click', () => {
    const aberto = alt.getAttribute('aria-expanded') !== 'true';
    alt.setAttribute('aria-expanded', String(aberto));
    alt.textContent = t(aberto ? 'guia.ocultar' : 'guia.mostrar');
    for (const id of ['guia-corpo', 'filtros', 'guia-detalhe']) $(id).hidden = !aberto;
    document.querySelector('.guia-nav').hidden = !aberto;
    if (aberto) guia.render(true);
  });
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
  const atalho = $('atalho-conforto');
  const sincronizarAtalho = () => atalho.setAttribute('aria-pressed', String(conf.checked));
  conf.addEventListener('change', () => { aplicar(); sincronizarAtalho(); }); aplicar(); sincronizarAtalho();
  $('kids-atalhos').hidden = false;
  atalho.addEventListener('click', () => { conf.checked = !conf.checked; aplicar(); sincronizarAtalho(); });
  $('atalho-comunicar').addEventListener('click', () => {
    $('kids-painel').scrollIntoView({ block: 'start', behavior: 'auto' });
    document.querySelector('#prancha .cartao')?.focus({ preventScroll: true });
  });

  // Sair do modo kids: PIN dos pais (recurso:perfis-kids) ou, sem PIN, a conta de sempre
  const dlg = $('portao'); const adulto = perfisKids.adulto; const campo = $('portao-resposta');
  $('sair-kids').addEventListener('click', () => {
    $('portao-pergunta').textContent = adulto.pergunta();
    if (adulto.temPin()) Object.assign(campo, { type: 'password', maxLength: 4, pattern: '[0-9]{4}' }); else Object.assign(campo, { type: 'text', pattern: '.*' });
    $('portao-erro').textContent = ''; campo.value = ''; dlg.showModal();
  });
  $('portao-cancelar').addEventListener('click', () => dlg.close());
  $('portao-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = await adulto.conferir(campo.value);
    if (r.ok) { perfisKids.loja.desativar(); location.href = './'; }
    else { $('portao-erro').textContent = r.erro; campo.value = ''; campo.focus(); }
  });
}

// Centra o canal no dial rolando SÓ a lista na horizontal (scrollIntoView também rolava a página,
// e na TV/1280x720 o player abria cortado no topo).
function centrarNoDial(b) {
  const lista = b?.closest('.dial-lista'); if (!lista) return;
  const l = lista.getBoundingClientRect(), r = b.getBoundingClientRect();
  lista.scrollLeft += (r.left + r.width / 2) - (l.left + l.width / 2);
}

function ligarControles() {
  $('ch-menos').addEventListener('click', () => passo(-1));
  $('ch-mais').addEventListener('click', () => passo(1));
  $('canal-volta').addEventListener('click', voltarCanal);
  $('sync').addEventListener('click', () => { sintonizar(estado.atual.id); aviso(t('player.sincronizado')); });
  $('som').addEventListener('click', () => { const on = player.alternarSom(); $('som').setAttribute('aria-pressed', String(on)); $('som').setAttribute('aria-label', t(on ? 'player.semSom' : 'player.som')); });
  $('legendas').addEventListener('click', () => { const on = player.alternarLegendas(); gravarLegendas(localStorage, on); $('legendas').setAttribute('aria-pressed', String(on)); });
  $('tela-cheia').addEventListener('click', () => {
    const m = document.querySelector('.moldura');
    if (document.fullscreenElement) document.exitFullscreen?.(); else m.requestFullscreen?.().catch(() => {});
  });
  $('fav').addEventListener('click', () => alternarFavorito(estado.atual.id));
  timer = montarTimerDormir({ select: $('timer'), t, aviso, hora, pausar: () => player.pausar(),
    sessao: (() => { try { return sessionStorage; } catch { return null; } })(), focarAviso: raiz.classList.contains('modo-tv') });
  $('idioma').value = idioma;
  $('idioma').addEventListener('change', (e) => { // troca manual: persiste e recarrega na grade do idioma
    try { localStorage.setItem(CHAVE_IDIOMA, e.target.value); } catch { /* sem storage: vale só pela URL */ }
    const u = new URL(location.href); u.searchParams.set('lang', e.target.value); u.searchParams.delete('canal'); location.href = u; });
  const btnTema = $('tema');
  const escuroAtual = () => (raiz.dataset.tema ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro')) === 'escuro';
  const rotular = () => { btnTema.setAttribute('aria-pressed', String(escuroAtual())); btnTema.setAttribute('aria-label', t(escuroAtual() ? 'nav.temaClaro' : 'nav.temaEscuro')); };
  btnTema.addEventListener('click', () => { const novo = escuroAtual() ? 'claro' : 'escuro'; raiz.dataset.tema = novo; localStorage.setItem('sintoniza:tema', novo); rotular(); });
  rotular();
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea, dialog, .grade')) return;
    if (e.key === 'PageUp') passo(1); else if (e.key === 'PageDown') passo(-1);
    else if (ehTeclaAnterior(e) && !e.target.isContentEditable && voltarCanal()) e.preventDefault();
  });
}

async function iniciar() {
  [dic, reserva] = await Promise.all([carregarDicionario(idioma), idioma === 'pt-BR' ? {} : carregarDicionario('pt-BR')]);
  traduzirPagina();
  const config = await carregarConfig(); configSite = config;
  const configAnuncios = carregarConfigAnuncios(config.anuncios); // em paralelo com a grade; falha → desligado
  const app = Boolean(globalThis.Capacitor?.isNativePlatform?.());
  audiencia = criarAudiencia({ endpoint: config.audiencia, idioma, nativo: app, canalAtual: () => estado.atual?.id,
    modoKids, canalInfantil: (id) => canalInfantil(estado.grade?.canais?.find((c) => c.id === id)), // modo infantil: nada é medido
    plataforma: () => (app ? (raiz.classList.contains('modo-tv') ? 'tv' : 'app') : 'site') });
  player = new Player($('player'), {
    aoTerminar: () => { if (estado.ponto?.live) estado.atual.live.falhou = true; sintonizar(estado.atual.id); },
    aoErro: aoErroPlayer, idioma, legendas: lerLegendas(localStorage), // recurso:ch-faixa
    aoEstado: (s) => {
      if (s === 1) timer?.acordar(); // deu play no player: acorda
      trava?.aoEstado(s); nativo?.aoEstado(s); audiencia?.aoEstado(s); perfisKids?.aoEstado(s);
      if (!estado.ponto || document.querySelector('.tela-video.sem-sinal-on')) { resil.desarmar(); return; }
      resil.aoEstado(s); if (s === 1) resil.tocando(estado.atual.id); // tocou de verdade: zera a sequência de pulos
    }, // recurso:trava-kids; nativo:tela-acesa; audiência; perfis-kids (tempo)
  });
  ligarControles();
  try { estado.grade = await carregarGrade(gradeDoIdioma(config, idioma), { reserva: config.gradesReserva?.[idioma] ?? config.gradeReserva, chave: chaveCacheGrade(idioma) }); }
  catch { $('player').replaceChildren(Object.assign(document.createElement('p'), { className: 'player-msg', textContent: t('player.erroGrade') })); return; }
  estado.epocaMs = Date.parse(estado.grade.epoca);
  nativo = montarNativo({ t, sintonizar, canais: () => estado.canais });
  // recurso:perfis-kids — perfil ativo filtra os canais kids pela faixa etária; tempo diário e hora de dormir
  if (modoKids) perfisKids = montarPerfisKids({ t, moldura: document.querySelector('.moldura'), tela: document.querySelector('.tela-video'),
    painel: $('kids-painel'), atalhos: $('kids-atalhos'), player, aviso, travaTela: nativo.travaTela, retomar: () => estado.atual && sintonizar(estado.atual.id) });
  estado.base = (modoKids ? canaisDoPerfil(filtrarCanaisKids(estado.grade.canais), perfisKids.perfil) : estado.grade.canais).slice().sort((a, b) => a.numero - b.numero);
  anuncios = montarAnuncios(await configAnuncios, modoKids, t, document, { nativo: nativo.nativo, admob: nativo.admob });
  if (modoKids) montarKids();
  montarGuia();
  if (!modoKids) zap = montarZapping({ obterCanais: () => estado.canais, obterFiltrados: canaisFiltrados, obterAtual: () => estado.atual, sintonizar, passo, t, idioma }); // recurso:zapping
  montarSurpresa({ obterCanais: () => estado.canais, obterFiltrados: canaisFiltrados, obterAtual: () => estado.atual, sintonizar, t }); // Surpreenda-me (também no kids: só canais kids)
  chFaixa = montarChFaixa({ t }); // recurso:ch-faixa — CH± e ações (cinema/trava) na faixa abaixo do vídeo
  // recurso:trava-kids — cadeado em .faixa-acoes (faixa abaixo do vídeo); diálogos na barra; nada sobre o iframe
  if (modoKids) trava = montarTravaKids({ t, player, chs: [$('ch-menos'), $('ch-mais')], trocar: (d) => { passo(d); return estado.atual; }, atual: () => estado.atual, acoes: chFaixa.acoes, barra: document.querySelector('.barra-ctrl'), tela: document.querySelector('.tela-video'), aviso, aoMudar: (on) => nativo.travaTela.aoMudar(on), adulto: perfisKids?.adulto });
  montarCinema({ t, barra: chFaixa?.acoes }); // recurso:cinema — botão na .faixa-acoes do A
  montarCompartilhar({ t, aviso, config, idioma, obter: () => ({ canal: estado.atual, programa: estado.ponto?.episodio?.titulo }) }); // recurso:compartilhar
  montarNaTv({ t, idioma, config, ativo: !modoKids && !raiz.classList.contains('modo-tv'), // recurso:na-tv (fora do kids e da TV)
    obter: () => ({ canal: estado.atual, ponto: estado.ponto, tempoPlayer: player?.tempo?.() ?? 0 }) });
  montarAppTV({ passo, t, zappingAtivo: !!zap, entrarNoGuia: () => estado.atual && guia.focarCanal(estado.atual.id) }); // recurso:app-tv — app nativo, Android TV (D-pad), cor da barra de status
  montarBusca({ t, idioma, obterCanais: () => estado.canais, epocaMs: () => estado.epocaMs, fimJanela: () => guia.dias.at(-1).fimMs, // recurso:busca
    sintonizar, mostrarDetalhe, aviso });
  // recurso:minha-grade — com "Só minha grade", CH±, números, guia e D-pad passam só pelos canais escolhidos
  estado.canais = canaisDaGrade(estado.base, minhaGrade);
  if (!modoKids) montarMinhaGrade({ // kids: editor escondido; vale a grade escolhida pelo adulto
    t, grade: minhaGrade, base: () => estado.base, favoritos: () => favs.lista(), aoMudar: aplicarMinhaGrade });
  desenharDial(); desenharFiltros(); desenharGuia();
  // continuar de onde parou: deep link > ?tv=1 > último canal (kids só canal kids) > padrão
  const inicial = escolherCanalInicial({ params, canais: estado.canais, ultimo: lerUltimo(), modoKids });
  sintonizar(inicial.id);
  // aberto a frio por deep link (getLaunchUrl): o link vence e o "Voltando…" não aparece (sem pisca)
  if (inicial.retomado) nativo.linkInicial.then((link) => { if (!link) aviso(t('player.voltando', { numero: estado.atual.numero, nome: estado.atual.nome })); });
  if (!modoKids) montarAvisoFavoritos();
  guia.irPara(0, Date.now()); desenharDias();
  if (!modoKids) montarRecursos({ idioma, moldura: document.querySelector('.moldura'), controles: $('controles') ?? document.querySelector('.controles'), sintonizar, lembretesNativos: nativo.lembretes, // recurso:foco-lembretes
    info: () => estado.ponto && { proximo: estado.ponto.proximo.titulo, proximoMs: estado.ponto.inicioMs + estado.ponto.episodio.duracao * 1000 } }).then((r) => { recursos = r; }).catch(() => {});
  setInterval(tique, 1000); tique();
  setInterval(() => guia.tique(), 30_000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') vigiarAtualizacao({ t });
}

iniciar();
