// Cache da grade: localStorage + HEAD/ETag. Sem rede, usa o que estiver salvo; sem nada salvo,
// a `reserva` (no app: data/grade.json embutido no APK, ver app/scripts/copiar-site.mjs).
const CHAVE = 'sintoniza:grade';
/**
 * Cabeçalho que o servidor pode exigir em /data/*.json (docs/protecao.md, fase 2 do Caddy): não é segredo,
 * só tira a grade do alcance de raspagem ingênua (curl/wget/robôs). Mesma origem: não gera preflight de CORS;
 * no app, o CapacitorHttp faz o pedido nativo.
 */
export const CABECALHO_CLIENTE = { 'X-Sintoniza-Cliente': 'web-1' };

const ler = (st, chave) => { try { return JSON.parse(st.getItem(chave)); } catch { return null; } };
const etagDe = (r) => r.headers?.get?.('etag') ?? null;

export async function carregarGrade(url, { fetch: f = globalThis.fetch, storage = globalThis.localStorage, reserva = null, chave = CHAVE } = {}) {
  const salvo = ler(storage, chave); // uma entrada por idioma (item 37)
  try {
    if (salvo?.etag) {
      const h = await f(url, { method: 'HEAD', cache: 'no-cache', headers: CABECALHO_CLIENTE });
      if (h.ok && etagDe(h) === salvo.etag) return salvo.dados;
    }
    const r = await f(url, { cache: 'no-cache', headers: CABECALHO_CLIENTE });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const dados = await r.json();
    try { storage.setItem(chave, JSON.stringify({ etag: etagDe(r), dados })); } catch { /* cota cheia */ }
    return dados;
  } catch (e) {
    if (salvo?.dados) return salvo.dados;
    if (reserva) {
      try { const r = await f(reserva); if (r.ok) return await r.json(); } catch { /* sem reserva utilizável */ }
    }
    throw e;
  }
}
