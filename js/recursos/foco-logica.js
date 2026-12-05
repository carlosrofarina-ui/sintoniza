// recurso:foco — lógica pura do modo foco (Pomodoro, preferências, tarefas). Sem DOM.
import { lerJson, gravarJson } from './armazenamento.js';

const MIN = 60_000;
const CHAVE_PREFS = 'sintoniza:foco:prefs';
const CHAVE_TAREFAS = 'sintoniza:foco:tarefas';
export const PREFS_PADRAO = Object.freeze({ foco: 25, pausa: 5, som: true, aberto: false });

const inteiro = (v, padrao, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : padrao; };

export class Pomodoro {
  constructor({ foco = 25, pausa = 5 } = {}) {
    this.foco = inteiro(foco, 25, 1, 90);
    this.pausa = inteiro(pausa, 5, 1, 30);
    this.zerar();
  }
  #duracao(fase = this.fase) { return (fase === 'foco' ? this.foco : this.pausa) * MIN; }
  zerar() { this.fase = 'foco'; this.ciclos = 0; this.inicioMs = null; this.acumuladoMs = 0; }
  iniciar(agora) { if (this.inicioMs == null) this.inicioMs = agora; }
  pausar(agora) { if (this.inicioMs != null) { this.acumuladoMs += agora - this.inicioMs; this.inicioMs = null; } }
  get rodando() { return this.inicioMs != null; }
  #decorrido(agora) { return this.acumuladoMs + (this.rodando ? agora - this.inicioMs : 0); }
  estado(agora) {
    return { fase: this.fase, rodando: this.rodando, restanteMs: Math.max(0, this.#duracao() - this.#decorrido(agora)), ciclos: this.ciclos };
  }
  /** Avança a fase se o tempo acabou; retorna a nova fase ('foco' | 'pausa') ou null. */
  avancar(agora) {
    if (!this.rodando) return null;
    const sobra = this.#decorrido(agora) - this.#duracao();
    if (sobra < 0) return null;
    if (this.fase === 'foco') this.ciclos++;
    this.fase = this.fase === 'foco' ? 'pausa' : 'foco';
    this.acumuladoMs = 0; this.inicioMs = agora - Math.min(sobra, this.#duracao() - 1);
    return this.fase;
  }
}

const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export const formatarRestante = mmss;
export const tituloFoco = (e, rotulo) => `${e.rodando ? '▶' : '❚❚'} ${mmss(e.restanteMs)} · ${rotulo}`;

export function lerPrefs(st) {
  const p = lerJson(st, CHAVE_PREFS, {});
  if (!p || typeof p !== 'object') return { ...PREFS_PADRAO };
  return { foco: inteiro(p.foco, 25, 1, 90), pausa: inteiro(p.pausa, 5, 1, 30), som: p.som !== false, aberto: p.aberto === true };
}
export function salvarPrefs(st, parcial) { gravarJson(st, CHAVE_PREFS, { ...lerPrefs(st), ...parcial }); }

export class Tarefas {
  constructor(st, limite = 7) {
    this.st = st; this.limite = limite;
    const l = lerJson(st, CHAVE_TAREFAS, []);
    this.lista = Array.isArray(l) ? l.filter((x) => x && typeof x.texto === 'string').slice(0, limite) : [];
  }
  #salvar() { gravarJson(this.st, CHAVE_TAREFAS, this.lista); }
  adicionar(texto) {
    const tx = String(texto ?? '').trim().slice(0, 120);
    if (!tx || this.lista.length >= this.limite) return null;
    const t = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, texto: tx, feita: false };
    this.lista.push(t); this.#salvar(); return t;
  }
  alternar(id) { const t = this.lista.find((x) => x.id === id); if (t) { t.feita = !t.feita; this.#salvar(); } return t; }
  remover(id) { this.lista = this.lista.filter((x) => x.id !== id); this.#salvar(); }
}
