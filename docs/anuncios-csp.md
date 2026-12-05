# Anúncios e CSP

## Estado atual
`config.json` → `ads.enabled: false`, `ads.client: ""`. Os espaços `#anuncio-player` (728×90, 320×100 no celular) e `#anuncio-guia` (300×250) ficam `hidden` e nenhum script de anúncio é carregado. `anunciosPermitidos(config, modoKids, canal)` retorna `false` no modo kids (`?modo=kids`) **e** sempre que o canal atual for infantil (`categoria: "kids"` ou `kids: true`), em qualquer modo. `montarAnuncios()` devolve `{ aplicar(canal) }`, chamado a cada troca de canal: em canal infantil os espaços ficam `hidden` e vazios, e nenhum script de anúncio é baixado.

Regras de posicionamento: o espaço `#anuncio-player` fica **fora** de `#player-area`, com `margin-block-start: 2rem` (nunca colado ao player). `saude.html` e as páginas legais não têm espaço de anúncio (testado em `tests/anuncios.test.mjs`).

## Ligar o AdSense
1. Em `config.json`: `"enabled": true`, `"client": "ca-pub-XXXXXXXXXXXXXXXX"`, e os IDs de bloco em `slots.player` / `slots.guia`.
2. Amplie a CSP (no `<meta>` do `index.html` **e** em `_headers`) somando:
   - `script-src`: `https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.googletagservices.com`
   - `frame-src`: `https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com`
   - `img-src`: `https://pagead2.googlesyndication.com https://*.g.doubleclick.net https://www.google.com https://*.adtrafficquality.google`
   - `connect-src`: `https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://*.g.doubleclick.net`
   - `style-src`: o AdSense injeta estilos inline; se o console acusar bloqueio, prefira servir a CSP por cabeçalho com `style-src-attr 'unsafe-inline'` (somente atributos) em vez de liberar `style-src` inteiro.
3. Consentimento (obrigatório para EEE/Reino Unido e recomendado pela LGPD): crie a mensagem de consentimento em AdSense → *Privacidade e mensagens* (CMP certificada do Google, ex-Funding Choices) e ligue `"consentimento": { "cmp": true }` em `config.json`. O script `https://fundingchoicesmessages.google.com/i/pub-XXXX?ers=1` é carregado **antes** do AdSense, e só quando `ads.enabled=true` (`cmpPermitida()` em `js/config.js`). Some à CSP:
   - `script-src`: `https://fundingchoicesmessages.google.com`
   - `frame-src`: `https://fundingchoicesmessages.google.com`
   - `connect-src`: `https://fundingchoicesmessages.google.com`
   - `img-src`: `https://fundingchoicesmessages.google.com`
   - `style-src`: a mensagem injeta estilos; mesma orientação do AdSense (`style-src-attr` por cabeçalho, nunca `'unsafe-inline'` em `style-src`/`script-src`).
   - Atualize `privacidade.html` (seção “Anúncios e cookies”) no mesmo deploy.
4. Os espaços já têm tamanho fixo no CSS: ligar anúncios não causa layout shift.
5. Não remova a checagem de modo kids/canal infantil em `js/config.js` (testada em `tests/modulos.test.mjs`).
