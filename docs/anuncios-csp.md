# Anúncios: painel, CSP e app

**Padrão: tudo desligado.** O dono liga e desliga pelo painel admin (página **Anúncios**, ver
`docs/painel.md`), sem deploy. Esta página diz o que mais precisa ser aplicado por rede (CSP no Caddy) e as
regras que o código garante.

## Como funciona

1. O painel valida os IDs (formato), grava `/var/lib/sintoniza/anuncios.json` e registra quem/quando/o quê
   em `/var/lib/sintoniza/anuncios-log.jsonl`.
2. O coletor publica a versão pública em `GET /api/anuncios` (Caddy → 127.0.0.1:8791, `Cache-Control:
   public, max-age=60`). Nada é escrito em `/var/www` e a unit systemd não muda (`ReadWritePaths` continua
   só `/var/lib/sintoniza`).
3. O site (`js/anuncios.js`) busca essa config ao carregar, com limite de 3 s. Se falhar, ou vier algo fora do
   formato, tudo fica desligado. Só então injeta os scripts das redes que estão **ligadas e ocupando um espaço**.

## Regras garantidas pelo código (e testadas)

- Nunca no modo kids (`?modo=kids`) nem em canal infantil (`categoria: "kids"` ou `kids: true`), em qualquer
  modo; ao zapear para um canal infantil, os espaços somem (`tests/anuncios.test.mjs`, `tests/ui-anuncios.mjs`).
- Só nos espaços reservados `#anuncio-player` (728×90, 320×100 no celular) e `#anuncio-guia` (300×250).
  Eles têm tamanho fixo no CSS, então não há layout shift. `#anuncio-player` fica fora de `#player-area`, a 2 rem
  do vídeo, e nada fica sobre o iframe (`scripts/player-limpo.mjs`).
- Tudo desligado: 0 pedidos a redes de anúncio e 0 erros de CSP (`tests/ui-anuncios.mjs`).
- **Consentimento (LGPD):** com AdSense ligado e sem a CMP do Google, o site mostra um aviso no fim da página
  (`#consentimento-anuncios`, nunca sobre o player). Sem aceite, o AdSense recebe
  `requestNonPersonalizedAds = 1` (anúncios não personalizados). A escolha fica em
  `localStorage['sintoniza:consentimento-anuncios']` (`sim`/`nao`). Com a opção CMP ligada, quem pergunta é a
  mensagem certificada do Google (Privacy & messaging), carregada antes do AdSense.
- Amazon: o espaço vira um link de afiliado `rel="sponsored"` (`amazon.com.br/?tag=…`), sem script. O OneLink
  (opcional) carrega o script da Amazon.
- "Outra rede": só snippets revisados em `scripts/painel/snippets-aprovados.json` (`id`, `nome`, `src` https,
  `csp`). Incluir um snippet é um PR: a CSP dele entra no `<meta>` do `index.html` (o teste
  `test_meta_do_index_cobre_todas_as_redes_aprovadas` cobra isso) e no Caddy.

## CSP: duas camadas

O navegador aplica **as duas** políticas, a do `<meta>` do `index.html` e a do cabeçalho do Caddy, e um
pedido só passa se as duas permitirem.

- O `<meta>` já inclui as origens de todas as redes aprovadas (AdSense, CMP e Amazon OneLink). Assim o site
  não precisa de deploy para ligar uma rede.
- O **cabeçalho do Caddy** é a chave de fato: hoje ele é estrito, sem nenhuma rede. Ao ligar uma rede no
  painel, o próprio painel mostra a CSP a somar. Aplique no Caddy **antes** de ligar a rede, ou os
  scripts ficam bloqueados (sem quebrar o site).
- Nunca `'unsafe-inline'`. O AdSense aplica estilos via CSSOM, o que a CSP não bloqueia. Se o console acusar
  `style-src` bloqueado, avalie `style-src-attr 'unsafe-inline'` **só no cabeçalho** e só com AdSense ligado.

Linha exata do `header { Content-Security-Policy … }` do bloco `sintoniza.38.49.216.109.sslip.io` por cenário:

### Tudo desligado (padrão, é o que está no Caddy hoje)

```caddy
		Content-Security-Policy "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com; img-src 'self' data: https://i.ytimg.com; style-src 'self'; font-src 'self'; connect-src 'self'; media-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
```

### AdSense (com o aviso de consentimento do próprio site)

```caddy
		Content-Security-Policy "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.googletagservices.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com; img-src 'self' data: https://i.ytimg.com https://pagead2.googlesyndication.com https://*.g.doubleclick.net https://www.google.com https://*.adtrafficquality.google; style-src 'self'; font-src 'self'; connect-src 'self' https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://*.g.doubleclick.net; media-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
```

### AdSense + CMP do Google (opção “Usar a mensagem de consentimento do Google”)

```caddy
		Content-Security-Policy "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.googletagservices.com https://fundingchoicesmessages.google.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com https://fundingchoicesmessages.google.com; img-src 'self' data: https://i.ytimg.com https://pagead2.googlesyndication.com https://*.g.doubleclick.net https://www.google.com https://*.adtrafficquality.google https://fundingchoicesmessages.google.com; style-src 'self'; font-src 'self'; connect-src 'self' https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://*.g.doubleclick.net https://fundingchoicesmessages.google.com; media-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
```

### Amazon com OneLink (sem OneLink, a Amazon é só um link e não precisa mudar nada)

```caddy
		Content-Security-Policy "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com https://z-na.amazon-adsystem.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com; img-src 'self' data: https://i.ytimg.com; style-src 'self'; font-src 'self'; connect-src 'self' https://z-na.amazon-adsystem.com; media-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
```

### AdSense + CMP + Amazon OneLink

```caddy
		Content-Security-Policy "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.googletagservices.com https://fundingchoicesmessages.google.com https://z-na.amazon-adsystem.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com https://fundingchoicesmessages.google.com; img-src 'self' data: https://i.ytimg.com https://pagead2.googlesyndication.com https://*.g.doubleclick.net https://www.google.com https://*.adtrafficquality.google https://fundingchoicesmessages.google.com; style-src 'self'; font-src 'self'; connect-src 'self' https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://*.g.doubleclick.net https://fundingchoicesmessages.google.com https://z-na.amazon-adsystem.com; media-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
```

Depois de trocar: `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`. Para desligar,
volte para a linha "Tudo desligado".

## App Android

- O app (variante local) lê `https://sintoniza.38.49.216.109.sslip.io/api/anuncios`. No app **nenhuma rede web
  carrega script** (AdSense, OneLink, "outra"). Só o link da Amazon pode aparecer, e o AdMob é nativo.
- **AdMob** fica preparado e desligado: `js/nativo/admob.js` usa `Capacitor.Plugins.AdMob` se existir; sem o
  plugin, é no-op. O plugin **não vem instalado** porque soma o Google Mobile Ads SDK (vários MB) ao APK.
  Para ativar:
  1. `cd app && npm i @capacitor-community/admob@^7` e incluir em `capacitorPlugins.lista` do `app/package.json`.
  2. Em `app/android/app/src/main/AndroidManifest.xml`, dentro de `<application>`:
     `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="ca-app-pub-…~…"/>`
     (o mesmo ID do app informado no painel).
  3. `npx cap sync android`; gerar o APK pelo workflow.
  4. No painel: ligar AdMob com o ID do app e o bloco de banner, e ligar a chave geral.

  O banner fica em `BOTTOM_CENTER`, longe do player, e some no modo ou canal infantil. Ele pede `npa: true`
  (não personalizado) até haver um fluxo de consentimento no app.
