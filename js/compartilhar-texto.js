// Compartilhar: texto e links (puro; usado no navegador e em scripts/compartilhar-paginas.mjs).

/** Base pública dos links: config.urlPublica, ou a origem real do site. No app (https://localhost) não há base própria. */
export function baseCompartilhar(config = {}, origem = '') {
  const limpa = (u) => u.replace(/\/+$/, '');
  if (config.urlPublica) return limpa(config.urlPublica);
  try {
    const u = new URL(origem);
    if (/^https?:$/.test(u.protocol) && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return limpa(u.origin);
  } catch { /* origem inválida */ }
  return null;
}

/** Página estática do canal (prévia do WhatsApp/Open Graph), que redireciona para /?canal=<id>. Em ES/EN: /es/c/<id>/, /en/c/<id>/. */
export const linkCanal = (base, id, idioma = 'pt-BR') => `${base.replace(/\/+$/, '')}${idioma === 'es' || idioma === 'en' ? `/${idioma}` : ''}/c/${encodeURIComponent(id)}/`;

/** Texto da mensagem; o programa vai em *negrito* do WhatsApp (asteriscos do título são removidos). */
export function mensagemCompartilhar(t, { canal, programa, link }) {
  const p = String(programa ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const v = { programa: p, numero: canal.numero, nome: canal.nome, link };
  return t(p ? 'compartilhar.mensagem' : 'compartilhar.mensagemSemPrograma', v);
}

export const urlWhatsApp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;

/** Página estática do programa (/p/<videoId>/; ES/EN: /es/p/, /en/p/<videoId>/), gerada no publicar por scripts/gerar-programas.mjs. */
export const linkPrograma = (base, videoId, idioma = 'pt-BR') => `${base.replace(/\/+$/, '')}${idioma === 'es' || idioma === 'en' ? `/${idioma}` : ''}/p/${encodeURIComponent(videoId)}/`;
