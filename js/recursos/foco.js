// recurso:foco — painel de Pomodoro + relógio + tarefas sobre o player.
import { Pomodoro, Tarefas, lerPrefs, salvarPrefs, tituloFoco, formatarRestante } from './foco-logica.js';
import { el, toast, bipe, icone } from './ui.js';

export function montarFoco({ t, idioma, moldura, botoes, st }) {
  const prefs = lerPrefs(st);
  const pomo = new Pomodoro(prefs);
  const tarefas = new Tarefas(st);
  const tituloOriginal = () => document.title;
  let tituloBase = tituloOriginal();
  const horaFmt = new Intl.DateTimeFormat(idioma, { hour: '2-digit', minute: '2-digit' });

  const botao = el('button', { type: 'button', class: 'botao rec-botao', 'aria-pressed': 'false', 'aria-controls': 'rec-foco', 'aria-keyshortcuts': 'Alt+Shift+F', title: t('foco.atalho') },
    icone('<circle cx="12" cy="13" r="7"/><path d="M12 13V9M10 3h4"/>'), el('span', { text: t('foco.abrir') }));
  botoes.append(botao);

  const relogio = el('p', { class: 'rec-relogio', 'aria-hidden': 'true' });
  const fase = el('p', { class: 'rec-fase' });
  const contador = el('p', { class: 'rec-contador', role: 'timer', 'aria-live': 'off' });
  const agulha = el('div', { class: 'rec-agulha', 'aria-hidden': 'true' });
  const iniciar = el('button', { type: 'button', class: 'botao botao-forte' });
  const zerar = el('button', { type: 'button', class: 'botao', text: t('foco.zerar') });
  const campoFoco = el('input', { id: 'rec-min-foco', type: 'number', min: '1', max: '90', inputmode: 'numeric', value: String(pomo.foco) });
  const campoPausa = el('input', { id: 'rec-min-pausa', type: 'number', min: '1', max: '30', inputmode: 'numeric', value: String(pomo.pausa) });
  const som = el('input', { id: 'rec-som', type: 'checkbox' }); som.checked = prefs.som;
  const ajustes = el('details', { class: 'rec-ajustes' }, el('summary', { text: t('foco.ajustes') }),
    el('p', {}, el('label', { for: 'rec-min-foco', text: t('foco.minFoco') }), campoFoco),
    el('p', {}, el('label', { for: 'rec-min-pausa', text: t('foco.minPausa') }), campoPausa),
    el('p', { class: 'rec-chave' }, som, el('label', { for: 'rec-som', text: t('foco.som') })));

  const lista = el('ul', { class: 'rec-tarefas' });
  const novaTarefa = el('input', { id: 'rec-nova', type: 'text', maxlength: '120', autocomplete: 'off', placeholder: t('foco.tarefaExemplo') });
  const form = el('form', { class: 'rec-nova' }, el('label', { for: 'rec-nova', class: 'sr', text: t('foco.novaTarefa') }), novaTarefa,
    el('button', { type: 'submit', class: 'botao', text: t('foco.adicionar') }));
  const fechar = el('button', { type: 'button', class: 'botao botao-leve botao-icone rec-fechar', 'aria-label': t('foco.fechar') }, icone('<path d="M6 6l12 12M18 6L6 18"/>'));

  const painel = el('section', { id: 'rec-foco', class: 'rec-foco', 'aria-labelledby': 'rec-foco-titulo', hidden: true },
    el('h2', { id: 'rec-foco-titulo', class: 'sr', text: t('foco.titulo') }), fechar,
    relogio,
    el('div', { class: 'rec-pomo' }, fase, contador, agulha, el('div', { class: 'rec-acoes' }, iniciar, zerar), ajustes),
    el('div', { class: 'rec-lista' }, el('h3', { text: t('foco.tarefas') }), lista, form));
  moldura.append(painel);

  function desenharTarefas() {
    lista.replaceChildren();
    if (!tarefas.lista.length) lista.append(el('li', { class: 'rec-vazio', text: t('foco.semTarefas') }));
    for (const x of tarefas.lista) {
      const id = `rec-t-${x.id}`;
      const cb = el('input', { type: 'checkbox', id }); cb.checked = x.feita;
      cb.addEventListener('change', () => { tarefas.alternar(x.id); desenharTarefas(); document.getElementById(id)?.focus(); });
      const rm = el('button', { type: 'button', class: 'botao botao-leve botao-icone', 'aria-label': t('foco.remover', { tarefa: x.texto }) }, icone('<path d="M6 6l12 12M18 6L6 18"/>'));
      rm.addEventListener('click', () => { tarefas.remover(x.id); desenharTarefas(); novaTarefa.focus(); });
      lista.append(el('li', { class: x.feita ? 'feita' : '' }, cb, el('label', { for: id, text: x.texto }), rm));
    }
    novaTarefa.disabled = tarefas.lista.length >= tarefas.limite;
  }

  let intervalo = 0;
  function tique() {
    const agora = Date.now();
    const nova = pomo.avancar(agora);
    if (nova) { const msg = t(nova === 'pausa' ? 'foco.fimFoco' : 'foco.fimPausa'); toast(msg); if (som.checked) bipe(); }
    const e = pomo.estado(agora);
    relogio.textContent = horaFmt.format(agora);
    fase.textContent = t(`foco.fase.${e.fase}`) + (e.ciclos ? ` · ${t('foco.ciclos', { n: e.ciclos })}` : '');
    contador.textContent = formatarRestante(e.restanteMs);
    const total = (e.fase === 'foco' ? pomo.foco : pomo.pausa) * 60_000;
    agulha.style.setProperty('--p', String(1 - e.restanteMs / total));
    painel.dataset.fase = e.fase;
    iniciar.textContent = t(e.rodando ? 'foco.pausar' : (e.restanteMs < total ? 'foco.retomar' : 'foco.iniciar'));
    if (e.rodando) document.title = `${tituloFoco(e, t(`foco.fase.${e.fase}`))} — ${tituloBase}`;
    else if (document.title !== tituloBase) document.title = tituloBase;
    if (painel.hidden && !e.rodando) { clearInterval(intervalo); intervalo = 0; }
  }
  const garantirTique = () => { if (!intervalo) intervalo = setInterval(tique, 1000); tique(); };

  iniciar.addEventListener('click', () => { const a = Date.now(); if (pomo.rodando) pomo.pausar(a); else pomo.iniciar(a); garantirTique(); });
  zerar.addEventListener('click', () => { pomo.zerar(); tique(); });
  const aplicarDuracoes = () => {
    const p = new Pomodoro({ foco: campoFoco.value, pausa: campoPausa.value });
    campoFoco.value = String(p.foco); campoPausa.value = String(p.pausa);
    pomo.foco = p.foco; pomo.pausa = p.pausa; salvarPrefs(st, { foco: p.foco, pausa: p.pausa }); tique();
  };
  campoFoco.addEventListener('change', aplicarDuracoes); campoPausa.addEventListener('change', aplicarDuracoes);
  som.addEventListener('change', () => salvarPrefs(st, { som: som.checked }));
  form.addEventListener('submit', (ev) => { ev.preventDefault(); if (tarefas.adicionar(novaTarefa.value)) { novaTarefa.value = ''; desenharTarefas(); } novaTarefa.focus(); });

  function alternar(abrir = painel.hidden, focar = true) {
    if (abrir) tituloBase = pomo.rodando ? tituloBase : document.title;
    painel.hidden = !abrir;
    moldura.classList.toggle('rec-com-foco', abrir);
    botao.setAttribute('aria-pressed', String(abrir));
    salvarPrefs(st, { aberto: abrir });
    if (abrir) { garantirTique(); if (focar) iniciar.focus(); } else { tique(); if (focar) botao.focus(); }
  }
  botao.addEventListener('click', () => alternar());
  fechar.addEventListener('click', () => alternar(false));
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); alternar(false); } });

  desenharTarefas();
  if (prefs.aberto) alternar(true, false);
  return { alternar, get aberto() { return !painel.hidden; } };
}
