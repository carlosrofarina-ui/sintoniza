// Configuração do site. Para ligar anúncios: ads.enabled=true, ads.client='ca-pub-...'
// e ajuste a CSP conforme docs/anuncios-csp.md.
export const CONFIG_PADRAO = Object.freeze({
  ads: Object.freeze({ enabled: false, client: '', slots: Object.freeze({ player: '', guia: '' }) }),
  // CMP certificada do Google (Privacy & messaging / Funding Choices). Só carrega com ads ligados.
  consentimento: Object.freeze({ cmp: false }),
  contato: Object.freeze({ email: 'CONTATO_EMAIL' }),
  grade: 'data/grade.json',
  urlPublica: '', // base dos links de compartilhar (/c/<id>/); vazio = origem do site
  // Coletor de audiência anônima (mesmo domínio, via Caddy → 127.0.0.1:8791). '' desliga.
  audiencia: 'api/evento',
});

/** Canal infantil: categoria kids ou flag kids. */
export const canalInfantil = (canal) => Boolean(canal && (canal.kids === true || canal.categoria === 'kids'));

/** Anúncios só com config ligada, fora do modo kids e nunca em canal infantil. */
export function anunciosPermitidos(config, modoKids, canal = null) {
  return !modoKids && !canalInfantil(canal) && config?.ads?.enabled === true && Boolean(config.ads.client);
}

/** A CMP só entra quando anúncios estão ligados e a flag de consentimento também. */
export function cmpPermitida(config) {
  return config?.ads?.enabled === true && Boolean(config.ads.client) && config?.consentimento?.cmp === true;
}
