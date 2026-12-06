// "Continue de onde parou": ao abrir, volta ao último canal assistido (só o id do canal, em localStorage).
// Prioridade: deep link (?canal= válido) > ?tv=1 (abre no padrão) > último canal > padrão (1º canal).
// Modo kids: `canais` já vem filtrado, e o último só vale se for canal kids.
const CHAVE = 'sintoniza:ultimoCanal';

export function lerUltimo(st = globalThis.localStorage) { try { return st.getItem(CHAVE); } catch { return null; } }
export function gravarUltimo(st = globalThis.localStorage, id) { try { st.setItem(CHAVE, id); } catch { /* bloqueado/cota */ } }

export function escolherCanalInicial({ params, canais, ultimo, modoKids = false }) {
  const existe = (id) => canais.find((c) => c.id === id && (!modoKids || c.kids));
  const link = params.get('canal');
  if (link && existe(link)) return { id: link, retomado: false };
  const padrao = { id: canais[0].id, retomado: false };
  if (params.get('tv') === '1') return padrao;
  if (ultimo && existe(ultimo)) return { id: ultimo, retomado: true };
  return padrao;
}
