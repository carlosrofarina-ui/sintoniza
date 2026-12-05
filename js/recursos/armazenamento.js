// recurso:foco-lembretes — leitura/escrita JSON tolerante a falhas (modo privado, cota cheia, JSON inválido).
export function lerJson(st, chave, padrao) {
  try { const v = st?.getItem(chave); return v == null ? padrao : JSON.parse(v); } catch { return padrao; }
}
export function gravarJson(st, chave, valor) {
  try { st?.setItem(chave, JSON.stringify(valor)); return true; } catch { return false; }
}
export const storageSeguro = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
