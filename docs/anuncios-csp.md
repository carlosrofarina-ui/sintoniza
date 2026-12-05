# Anúncios e CSP

## Estado atual
`config.json` → `ads.enabled: false`, `ads.client: ""`. Os espaços `#anuncio-player` (728×90, 320×100 no celular) e `#anuncio-guia` (300×250) ficam `hidden` e nenhum script de anúncio é carregado. No modo kids (`?modo=kids`) `anunciosPermitidos()` sempre retorna `false`, mesmo com anúncios ligados.

## Ligar o AdSense
1. Em `config.json`: `"enabled": true`, `"client": "ca-pub-XXXXXXXXXXXXXXXX"`, e os IDs de bloco em `slots.player` / `slots.guia`.
2. Amplie a CSP (no `<meta>` do `index.html` **e** em `_headers`) somando:
   - `script-src`: `https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.googletagservices.com`
   - `frame-src`: `https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com`
   - `img-src`: `https://pagead2.googlesyndication.com https://*.g.doubleclick.net https://www.google.com https://*.adtrafficquality.google`
   - `connect-src`: `https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://*.g.doubleclick.net`
   - `style-src`: o AdSense injeta estilos inline; se o console acusar bloqueio, prefira servir a CSP por cabeçalho com `style-src-attr 'unsafe-inline'` (somente atributos) em vez de liberar `style-src` inteiro.
3. Os espaços já têm tamanho fixo no CSS: ligar anúncios não causa layout shift.
4. Não remova a checagem de modo kids em `js/config.js` (testada em `tests/modulos.test.mjs`).
