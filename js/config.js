// Configuração do site. Para ligar anúncios: ads.enabled=true, ads.client='ca-pub-...'
// e ajuste a CSP conforme docs/anuncios-csp.md.
export const CONFIG_PADRAO = Object.freeze({
  // Anúncios: config publicada pelo painel admin (GET /api/anuncios, cache de 60 s). Padrão: tudo desligado.
  anuncios: 'api/anuncios',
  contato: Object.freeze({ email: 'CONTATO_EMAIL' }),
  grade: 'data/grade.json',
  // Grade própria por idioma (item 37); idioma sem entrada usa `grade`.
  grades: Object.freeze({ 'pt-BR': 'data/grade.json', es: 'data/grade-es.json', en: 'data/grade-en.json' }),
  urlPublica: '', // base dos links de compartilhar (/c/<id>/); vazio = origem do site
  // Coletor de audiência anônima (mesmo domínio, via Caddy → 127.0.0.1:8791). '' desliga.
  audiencia: 'api/evento',
});

/** Canal infantil: categoria kids ou flag kids. */
export const canalInfantil = (canal) => Boolean(canal && (canal.kids === true || canal.categoria === 'kids'));

/** Rede ligada e com o que precisa (cfg já normalizado por js/anuncios.js). */
export const redeAtiva = (cfg, rede) => Boolean(cfg?.ligado && rede && cfg.redes?.[rede]?.ligada);

/** Anúncios só com a chave mestra ligada, algum espaço com rede ativa, fora do modo kids e nunca em canal infantil. */
export function anunciosPermitidos(cfg, modoKids, canal = null) {
  return !modoKids && !canalInfantil(canal) && cfg?.ligado === true
    && Object.values(cfg.espacos ?? {}).some((r) => redeAtiva(cfg, r));
}

/** A CMP do Google só entra com AdSense ligado e a opção de CMP marcada no painel. */
export function cmpPermitida(cfg) {
  return redeAtiva(cfg, 'adsense') && cfg.redes.adsense.cmp === true;
}
