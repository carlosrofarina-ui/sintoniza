export const IDIOMAS = ['pt-BR', 'es', 'en'];
export const PADRAO = 'pt-BR';

/** Ordem: ?lang > idioma salvo (troca manual no seletor) > idiomas do navegador > pt-BR. */
export function escolherIdioma(search = '', linguas = [], salvo = null) {
  const p = new URLSearchParams(search).get('lang');
  const casar = (l) => IDIOMAS.find((i) => i.toLowerCase() === l.toLowerCase())
    ?? IDIOMAS.find((i) => i.split('-')[0] === l.split('-')[0].toLowerCase());
  if (p && casar(p)) return casar(p);
  if (salvo && IDIOMAS.includes(salvo)) return salvo;
  for (const l of linguas) { const m = casar(l); if (m) return m; }
  return PADRAO;
}

const buscar = (dic, chave) => chave.split('.').reduce((o, k) => (o == null ? o : o[k]), dic);

export function traduzir(dic, chave, vars = {}, reserva = null) {
  let t = buscar(dic, chave);
  const vazio = (x) => typeof x !== 'string' || x === '';
  if (vazio(t) && reserva) t = buscar(reserva, chave);
  if (vazio(t)) return chave;
  return t.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}

export async function carregarDicionario(idioma, fetchFn = fetch) {
  const r = await fetchFn(`i18n/${idioma}.json`);
  return r.ok ? r.json() : {};
}
