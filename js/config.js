// Configuração do site. Para ligar anúncios: ads.enabled=true, ads.client='ca-pub-...'
// e ajuste a CSP conforme docs/anuncios-csp.md.
export const CONFIG_PADRAO = Object.freeze({
  ads: Object.freeze({ enabled: false, client: '', slots: Object.freeze({ player: '', guia: '' }) }),
  grade: 'data/grade.json',
});

export function anunciosPermitidos(config, modoKids) {
  return !modoKids && config?.ads?.enabled === true && Boolean(config.ads.client);
}
