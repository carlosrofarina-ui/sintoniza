// recurso:lembretes — lógica pura dos lembretes do EPG. Sem DOM.
import { lerJson, gravarJson } from './armazenamento.js';

const CHAVE = 'sintoniza:lembretes';
export const ANTECEDENCIA_MS = 5 * 60_000;
const quando = (l) => l.inicio - ANTECEDENCIA_MS;

/** Atraso (ms) até o próximo aviso pendente (5 min antes ou "começou agora"); 0 se já devido; null se não há nada. */
export function proximoAtraso(lista, agora) {
  const p = lista.flatMap((l) => [...(l.avisado ? [] : [quando(l)]), ...(l.comecou ? [] : [l.inicio])]);
  return p.length ? Math.max(0, Math.min(...p) - agora) : null;
}

export class Lembretes {
  constructor(st) {
    this.st = st;
    const l = lerJson(st, CHAVE, []);
    this.lista = Array.isArray(l) ? l.filter((x) => x && Number.isFinite(x.inicio) && typeof x.canalId === 'string') : [];
  }
  #salvar() { this.lista.sort((a, b) => a.inicio - b.inicio); gravarJson(this.st, CHAVE, this.lista); }
  tem(canalId, inicio) { return this.lista.some((l) => l.canalId === canalId && l.inicio === inicio); }
  adicionar({ canalId, canal, titulo, inicio }, agora) {
    if (!(inicio > agora) || this.tem(canalId, inicio)) return null;
    const l = { id: `${canalId}@${inicio}`, canalId, canal: String(canal ?? ''), titulo: String(titulo ?? ''), inicio, avisado: false, comecou: false };
    this.lista.push(l); this.#salvar(); return l;
  }
  remover(id) { this.lista = this.lista.filter((l) => l.id !== id); this.#salvar(); }
  devidos(agora) { return this.lista.filter((l) => !l.avisado && quando(l) <= agora && l.inicio > agora - ANTECEDENCIA_MS); }
  /** Programas que acabaram de começar (até 5 min atrás) e ainda não tiveram o aviso "começou agora". */
  comecando(agora) { return this.lista.filter((l) => !l.comecou && l.inicio <= agora && l.inicio > agora - ANTECEDENCIA_MS); }
  marcarComecou(id) { const l = this.lista.find((x) => x.id === id); if (l) { l.comecou = true; l.avisado = true; this.#salvar(); } }
  marcarAvisado(id) { const l = this.lista.find((x) => x.id === id); if (l) { l.avisado = true; this.#salvar(); } }
  /** Remove lembretes de programas que já terminaram de começar há mais de 5 min. */
  limpar(agora) { const n = this.lista.length; this.lista = this.lista.filter((l) => l.inicio > agora - ANTECEDENCIA_MS); if (n !== this.lista.length) this.#salvar(); }
}
