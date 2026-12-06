// Cache da grade: localStorage + HEAD/ETag. Sem rede, usa o que estiver salvo; sem nada salvo,
// a `reserva` (no app: data/grade.json embutido no APK, ver app/scripts/copiar-site.mjs).
const CHAVE = 'sintoniza:grade';

const ler = (st) => { try { return JSON.parse(st.getItem(CHAVE)); } catch { return null; } };
const etagDe = (r) => r.headers?.get?.('etag') ?? null;

export async function carregarGrade(url, { fetch: f = globalThis.fetch, storage = globalThis.localStorage, reserva = null } = {}) {
  const salvo = ler(storage);
  try {
    if (salvo?.etag) {
      const h = await f(url, { method: 'HEAD', cache: 'no-cache' });
      if (h.ok && etagDe(h) === salvo.etag) return salvo.dados;
    }
    const r = await f(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const dados = await r.json();
    try { storage.setItem(CHAVE, JSON.stringify({ etag: etagDe(r), dados })); } catch { /* cota cheia */ }
    return dados;
  } catch (e) {
    if (salvo?.dados) return salvo.dados;
    if (reserva) {
      try { const r = await f(reserva); if (r.ok) return await r.json(); } catch { /* sem reserva utilizável */ }
    }
    throw e;
  }
}
