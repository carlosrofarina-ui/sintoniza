// Perfis kids (item 40): só no aparelho (localStorage com try/catch), sem conta nem servidor.
// Faixa etária filtra os canais kids; tempo diário conta só vídeo tocando; hora de dormir; PIN dos pais com
// hash + sal e bloqueio progressivo. Funções puras/injetáveis (relógio e storage) para os testes.

export const FAIXAS = Object.freeze({ '0-3': [0, 3], '4-6': [4, 6], '7-9': [7, 9], '10-12': [10, 12] });
export const LIMITES_MIN = Object.freeze([30, 60, 90, 120]); // null = sem limite
export const AVATARES = Object.freeze(['foguete', 'estrela', 'planeta', 'lua', 'nuvem', 'peixe', 'gato', 'cometa']);
export const MAX_PERFIS = 4;
export const IDADES_PADRAO = Object.freeze([4, 12]); // canal kids sem faixa = 4+
export const AVISO_MS = 5 * 60_000;
export const MARCAR_MAX_MS = 60_000; // uma marcação nunca soma mais que isto (aparelho dormiu, relógio pulou)

const CH = { perfis: 'sintoniza:perfis', ativo: 'sintoniza:perfil', pin: 'sintoniza:pin', tempo: 'sintoniza:tempo', tentativas: 'sintoniza:pin-tentativas' };
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const lerJson = (st, k, padrao) => { try { const v = st?.getItem(k); return v == null ? padrao : JSON.parse(v); } catch { return padrao; } };
const gravarJson = (st, k, v) => { try { st?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const apagar = (st, k) => { try { st?.removeItem(k); } catch { /* sem storage */ } };

/** Canal kids aparece para a faixa se as idades se sobrepõem. */
export function canalPermitido(canal, faixa) {
  const f = FAIXAS[faixa]; if (!f) return true;
  const [min, max] = Array.isArray(canal?.idades) ? canal.idades : IDADES_PADRAO;
  return min <= f[1] && max >= f[0];
}
/** Canais do perfil: faixas sobrepostas. Se nenhum servir (ex.: grade ES sem canal 10–12), usa os feitos para crianças
 *  MENORES (idade mínima ≤ topo da faixa) — mais novo é sempre seguro; nunca mostra conteúdo de faixa maior. */
export function canaisDoPerfil(canais, perfil) {
  if (!perfil) return canais;
  const ok = canais.filter((c) => canalPermitido(c, perfil.faixa));
  const f = FAIXAS[perfil.faixa];
  return ok.length || !f ? ok : canais.filter((c) => (Array.isArray(c.idades) ? c.idades : IDADES_PADRAO)[0] <= f[1]);
}

export const chaveDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const minutosDoDia = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export function novoPerfil({ nome, avatar, faixa, limiteMin = null, dormir = null, acordar = '07:00' }) {
  return { id: 'p' + Math.random().toString(36).slice(2, 10), nome: String(nome ?? '').trim(), avatar, faixa, limiteMin, dormir, acordar };
}
/** @returns {string[]} campos inválidos (vazio = ok) */
export function validarPerfil(p) {
  const e = [];
  if (!p?.nome || p.nome.length > 20) e.push('nome');
  if (!AVATARES.includes(p?.avatar)) e.push('avatar');
  if (!FAIXAS[p?.faixa]) e.push('faixa');
  if (p?.limiteMin != null && !LIMITES_MIN.includes(p.limiteMin)) e.push('limiteMin');
  if (p?.dormir != null && !HORA.test(p.dormir)) e.push('dormir');
  if (!HORA.test(p?.acordar ?? '')) e.push('acordar');
  return e;
}

/** Hora de dormir: de `dormir` até `acordar` (pode cruzar a meia-noite). */
export function dormindo(perfil, data) {
  if (!perfil?.dormir) return false;
  const a = minutosDoDia(perfil.dormir), b = minutosDoDia(perfil.acordar ?? '07:00'), m = data.getHours() * 60 + data.getMinutes();
  return a <= b ? m >= a && m < b : m >= a || m < b;
}

/** 'ok' | 'aviso' (≤ 5 min) | 'esgotado' | 'dormir' — dormir tem prioridade. */
export function estadoPerfil(perfil, usadoMs, extraMs, data) {
  if (!perfil) return { estado: 'ok', restanteMs: Infinity };
  if (dormindo(perfil, data)) return { estado: 'dormir', restanteMs: 0 };
  if (perfil.limiteMin == null) return { estado: 'ok', restanteMs: Infinity };
  const restanteMs = Math.max(0, perfil.limiteMin * 60_000 + extraMs - usadoMs);
  return { estado: restanteMs <= 0 ? 'esgotado' : restanteMs <= AVISO_MS ? 'aviso' : 'ok', restanteMs };
}

/** Tempo assistido por perfil e por dia local. tocar()/pausar() seguem o estado do player; marcar() grava sem parar. */
export class Relogio {
  constructor({ storage = globalThis.localStorage, agora = () => Date.now() } = {}) { Object.assign(this, { storage, agora }); this.perfil = null; this.desde = null; }
  #dados() { const d = lerJson(this.storage, CH.tempo, {}); const hoje = chaveDia(new Date(this.agora())); return d.dia === hoje ? d : { dia: hoje, usado: {}, extra: {} }; }
  #somar() {
    if (this.perfil == null || this.desde == null) return;
    const agora = this.agora(), delta = Math.min(MARCAR_MAX_MS, Math.max(0, agora - this.desde));
    this.desde = agora;
    if (!delta) return;
    const d = this.#dados(); d.usado[this.perfil] = (d.usado[this.perfil] ?? 0) + delta; gravarJson(this.storage, CH.tempo, d);
  }
  tocar(perfilId) { this.#somar(); this.perfil = perfilId; this.desde = this.agora(); }
  pausar() { this.#somar(); this.desde = null; }
  marcar() { this.#somar(); }
  usadoMs(id) { return this.#dados().usado[id] ?? 0; }
  extraMs(id) { return this.#dados().extra?.[id] ?? 0; }
  estender(id, min) { const d = this.#dados(); d.extra = d.extra ?? {}; d.extra[id] = (d.extra[id] ?? 0) + min * 60_000; gravarJson(this.storage, CH.tempo, d); }
}

export const pinValido = (pin) => /^\d{4}$/.test(String(pin));
export async function hashPin(pin, sal) {
  const dados = new TextEncoder().encode(`sintoniza:${sal}:${pin}`);
  const h = await globalThis.crypto.subtle.digest('SHA-256', dados);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Bloqueio progressivo do PIN: a cada 5 erros seguidos, 1 min; da 2ª vez em diante, 5 min. */
export class Tentativas {
  constructor({ storage = globalThis.localStorage, agora = () => Date.now() } = {}) { Object.assign(this, { storage, agora }); }
  #ler() { return lerJson(this.storage, CH.tentativas, { erros: 0, ate: 0 }); }
  erros() { return this.#ler().erros; }
  bloqueadoMs() { return Math.max(0, this.#ler().ate - this.agora()); }
  erro() {
    const s = this.#ler(); s.erros += 1;
    if (s.erros % 5 === 0) s.ate = this.agora() + (s.erros === 5 ? 60_000 : 5 * 60_000);
    gravarJson(this.storage, CH.tentativas, s);
  }
  acerto() { apagar(this.storage, CH.tentativas); }
}

/** Perfis + perfil ativo + PIN, no localStorage. Tudo tolera storage bloqueado (modo privado, cota cheia). */
export class Loja {
  constructor(storage = globalThis.localStorage) { this.storage = storage; }
  perfis() { const l = lerJson(this.storage, CH.perfis, []); return Array.isArray(l) ? l.filter((p) => !validarPerfil(p).length) : []; }
  salvarPerfil(p) {
    const erros = validarPerfil(p); if (erros.length) throw new Error(`perfil inválido: ${erros.join(',')}`);
    const l = this.perfis(); const i = l.findIndex((x) => x.id === p.id);
    if (i < 0 && l.length >= MAX_PERFIS) throw new Error(`no máximo ${MAX_PERFIS} perfis`);
    if (i < 0) l.push(p); else l[i] = p;
    gravarJson(this.storage, CH.perfis, l); return p;
  }
  removerPerfil(id) { gravarJson(this.storage, CH.perfis, this.perfis().filter((p) => p.id !== id)); if (lerJson(this.storage, CH.ativo, null) === id) apagar(this.storage, CH.ativo); }
  ativar(id) { gravarJson(this.storage, CH.ativo, id); }
  desativar() { apagar(this.storage, CH.ativo); }
  ativo() { const id = lerJson(this.storage, CH.ativo, null); return this.perfis().find((p) => p.id === id) ?? null; }
  temPin() { const p = lerJson(this.storage, CH.pin, null); return Boolean(p?.hash && p?.sal); }
  async definirPin(pin) {
    if (!pinValido(pin)) throw new Error('PIN deve ter 4 dígitos');
    const sal = [...globalThis.crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
    gravarJson(this.storage, CH.pin, { sal, hash: await hashPin(pin, sal) });
  }
  async conferirPin(pin) { const p = lerJson(this.storage, CH.pin, null); return Boolean(p?.hash) && pinValido(pin) && (await hashPin(pin, p.sal)) === p.hash; }
  /** "Esqueci o PIN": apaga PIN, perfis, perfil ativo, tempo e tentativas (sem recuperação). */
  redefinir() { for (const k of Object.values(CH)) apagar(this.storage, k); }
}
