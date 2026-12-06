# App Android (Sintoniza Play) — Capacitor

Casca Capacitor do site, mesmo código e visual. Pasta **`app/`** (não `android/` na raiz:
mantém o site limpo e isola node_modules/Gradle do app).

| Item | Valor |
|---|---|
| appId / nome | `app.sintonizaplay` / "Sintoniza Play" |
| Config | `app/capacitor.config.json` (`androidScheme: https`, `hostname: localhost`, `CapacitorHttp` ligado) |
| webDir | `app/www` (gerado, não versionado) |
| Build | GitHub Actions `.github/workflows/android.yml` → artefato `sintoniza-play-debug-local` (APK debug) |

## Abordagem escolhida: assets locais + dados remotos

O spike (job `Emulador API 34`) compara duas variantes no emulador:

- **local** (escolhida): o site vai dentro do APK, servido em `https://localhost`. A casca abre
  offline; grade (`data/grade.json`) e status (`data/status.json`) vêm sempre do servidor
  (`SINTONIZA_SERVIDOR`, padrão `https://sintoniza.38.49.216.109.sslip.io`), com fallback no
  cache local (`js/cache.js`: localStorage + ETag). O player do YouTube recebe origin/referrer
  `https://localhost`, que evita os erros 150/152/153 de WebView sem origin.
- **remota** (comparação): `server.url` aponta para o site. Funciona sem CORS, mas sem rede o app
  abre em branco e cada deploy do site muda o app sem versão — por isso fica só como referência
  (o job dela tem `continue-on-error`).

**Por que `CapacitorHttp`:** o servidor (Caddy) não envia `Access-Control-Allow-Origin`, então um
`fetch` de `https://localhost` para a grade seria bloqueado por CORS. `CapacitorHttp` (do
`@capacitor/core`, não é plugin extra) troca o `fetch` pela pilha HTTP nativa só no app. A
alternativa é liberar CORS para `https://localhost` no Caddyfile (decisão do dono; não mexido).

## O que `app/scripts/copiar-site.mjs` faz

Copia a raiz para `app/www` sem `docs`, `tests`, `scripts`, `deploy`, `data`, `app` e arquivos de
repo, e ajusta **só a cópia**: `config.json` (grade remota), `js/saude.js` (status remoto), CSP
(`connect-src`/`img-src` + origem do servidor; continua sem `unsafe-inline`) e injeta
`nativo/diagnostico.js` no `index.html`. Esse módulo, só em plataforma nativa, ouve as mensagens do
iframe do YouTube e escreve `[sintoniza-app] yt-estado N` no console → logcat
(`Capacitor/Console`). Nada encosta no iframe.

## CI

- Job `apk` (PR, push na main, semanal, manual) para as variantes `local` e `remota`: `npm test` do
  app, cópia, `cap sync`, ícone/splash provisórios via `@capacitor/assets` a partir de
  `img/icone-512.png`, `assembleDebug`. Artefatos `sintoniza-play-debug-local` e
  `sintoniza-play-debug-remota`.
- Jobs `emulador` e `controle` **não bloqueantes**: só rodam em `workflow_dispatch` e no agendamento
  semanal, com `continue-on-error`, e nunca deixam um PR vermelho. O emulador (API 34 x86_64) instala o
  APK, abre o app e espera `yt-estado 1` (PLAYING) por até 300 s. Ele publica `smoke-emulador-*` com
  `tela.png` e logcat. O `controle` abre o site real em Chromium no runner.

## Rodar localmente (máquina com Android SDK — não na VPS)

```sh
cd app && npm ci && npm run android:debug   # APK em android/app/build/outputs/apk/debug/
```

## Pontos de extensão

- Plugins nativos (W2): `app/android/app/src/main/java/app/sintonizaplay/plugins/` e
  `app/package.json` (`dependencies` + `capacitorPlugins.lista`).
- No site, código nativo só por detecção: `window.Capacitor?.isNativePlatform?.()`.
- Nunca versionar keystore/senhas (`app/.gitignore` bloqueia `*.jks`/`*.keystore`).

## Resultado do spike (2026-12-05) — bloqueado pelo ambiente do CI

Run com os logs (artefatos `smoke-emulador-*` e `controle-chromium`):
https://github.com/carlosrofarina-ui/sintoniza/actions/runs/47582757899
(e o run anterior, com a variante "hostname do site":
https://github.com/carlosrofarina-ui/sintoniza/actions/runs/47581693536)

| Variante | Origin | Resultado no emulador (GitHub Actions) |
|---|---|---|
| local | https://localhost | BUFFERING (3) → erro 150 em todo canal |
| pacote | https://app.sintonizaplay | BUFFERING (3) → erro 150 |
| ua | app.sintonizaplay + UA sem "wv" | BUFFERING (3) → erro 150 |
| remota | site via server.url | "Este vídeo não pode ser exibido aqui" (screenshot) |
| **controle** | site real em Chromium desktop no runner | **erro 150 também** |
| controle na VPS | site real em Chromium (mesmo script) | **PLAYING (1)** |

Conclusão: o erro 150 vem da rede do GitHub Actions (IPs de datacenter recusados pelo YouTube),
não do WebView nem do origin: o mesmo site falha em Chromium puro no runner e toca da VPS. O WebView
carrega a IFrame API, cria o player e recebe eventos em todas as variantes. **Ainda não está provado
que o vídeo toca no WebView.** Não vamos montar proxy na VPS (decisão do coordenador).

## Plano de validação em aparelho real

1. Baixar os APKs `sintoniza-play-debug-local` e `sintoniza-play-debug-remota` (artefatos do job
   `apk` ou do link com senha do coordenador) e instalar no celular com "fontes desconhecidas".
2. Testar no Wi-Fi e depois no 4G. Abrir o app: o primeiro canal deve tocar sem som em até ~10 s.
   Trocar 3 canais (CH±), ligar o som, abrir o guia e o modo kids.
3. Em modo avião, reabrir o app: na variante `local`, a casca abre e mostra a grade do cache; a
   `remota` não abre.
4. Opcional: celular via USB e `adb logcat -s Capacitor/Console | grep sintoniza-app`. Precisa aparecer
   `yt-estado 1`. Também dá para ver o WebView em `chrome://inspect`, porque o build debug tem a
   depuração ligada.
5. Se `local` tocar, ela fica como abordagem oficial e o smoke do emulador continua informativo. Se
   só `remota` tocar, mudar `server.url` e rever esta página. Se nenhuma tocar com erro 150/152/153,
   testar o origin `app.sintonizaplay` (variante `pacote` no workflow).

## Recursos nativos (W2)

Camada web em `js/nativo/` (no-op no navegador) + plugins em `app/package.json` (`capacitorPlugins.lista`).

- **Tela acesa** (`@capacitor-community/keep-awake`): ligada enquanto o vídeo toca.
- **Lembretes** (`@capacitor/local-notifications`): notificações locais agendadas 5 min antes; funcionam com o
  app fechado. `POST_NOTIFICATIONS` (Android 13+) é pedida só ao tocar em "Lembrar-me" pela 1ª vez.
- **Voltar / deep links** (`@capacitor/app`): `sintoniza://canal/102` e `https://sintoniza.38.49.216.109.sslip.io/?canal=<id>`.
  O filtro https não tem `autoVerify` (falta `/.well-known/assetlinks.json` no servidor): o Android pergunta com qual app abrir.
- **Android TV**: `LEANBACK_LAUNCHER`, `leanback`/`touchscreen` não obrigatórios, banner
  `res/drawable-xhdpi/tv_banner.png` (320×180, copiado de `app-assets/tv-banner.png` do PR #20; regenere com
  `scripts/gerar-tv-banner.mjs` e copie de novo se o banner mudar).
- **Trava infantil real** (plugin local `TravaTela`, registrado na `MainActivity`): ao ativar a trava do modo kids
  chama `Activity.startLockTask()` (fixação de tela). Sem permissões; como o app não é *device owner*, o Android
  mostra o próprio aviso "App fixado" e bloqueia Início/Recentes/notificações. Destravar continua sendo o gesto de
  3 s ou o portão parental → `stopLockTask()`. O usuário também pode soltar pelo gesto do sistema; recomende aos
  pais ligar "Pedir PIN antes de liberar" nas configurações de fixação do Android.

### Smoke test dos recursos nativos (bloqueante no CI)

Job `nativo` do `android.yml`: emulador API 34 com o APK `local`, roda `app/scripts/smoke-nativo.sh`
(tenta 2x). Não depende do YouTube. Fala com o WebView pelo DevTools (`webContentsDebuggingEnabled`, CDP via
`adb forward … localabstract:webview_devtools_remote_<pid>` e `app/scripts/cdp-webview.mjs`) e confere:

| | verificação | como |
|---|---|---|
| a | abre sem crash, shell carregado | `document.title` contém "Sintoniza Play"; logcat sem `FATAL EXCEPTION` |
| b | trava de tela | `TravaTela.fixar()` → `estado().fixada === true` (confirma o diálogo de fixação se houver); `soltar()` → `false` |
| c | deep link | `am start -a VIEW -d sintoniza://canal/102` → URL com `?canal=cantigas` |
| d | notificação local | `pm grant POST_NOTIFICATIONS`; `LocalNotifications.schedule` em 10 s → aparece no `dumpsys notification` |
| e | tela acesa | `KeepAwake.keepAwake()` → `isKeptAwake` true (e `KEEP_SCREEN_ON`); `allowSleep()` → false |

Artefato `smoke-nativo`: logcat, dumpsys de notificações e captura de tela (por tentativa, se falhar).

Rodar localmente (máquina com Android SDK e Node 22, emulador ou aparelho com depuração USB ligado):

```sh
cd app && npm ci && npm run copiar && npx cap sync android && (cd android && ./gradlew assembleDebug)
cd .. && ASSENTAR=5 bash app/scripts/smoke-nativo.sh app/android/app/build/outputs/apk/debug/app-debug.apk smoke-nativo
# avaliar algo avulso no WebView (com o adb forward feito pelo script):
node app/scripts/cdp-webview.mjs 9222 'Capacitor.Plugins.TravaTela.estado()'
```

## Barras do sistema (safe areas) e grade remota

- **Edge-to-edge** (Android 15 força): `capacitor.config.json` → `android.adjustMarginsForEdgeToEdge: "force"`.
  O WebView recebe margens iguais às barras de status/navegação (gestos ou 3 botões, retrato e paisagem),
  então nada da página fica atrás delas. O CSS também respeita `env(safe-area-inset-*)` (`viewport-fit=cover`):
  topo/rodapé/laterais (`css/recursos/app-tv.css`), avisos flutuantes, modo cinema e modo ambiente. No
  navegador comum os insets valem 0 e nada muda. Teste: `tests/ui-safe-area.mjs` (insets reais via CDP
  `Emulation.setSafeAreaInsetsOverride`, 390×844 e 844×390, screenshots em `$SHOTS`).
- **Grade**: o app busca `https://sintoniza.38.49.216.109.sslip.io/data/grade.json` (URL num só lugar:
  `SERVIDOR_PADRAO`/`SINTONIZA_SERVIDOR` em `app/scripts/copiar-site.mjs`), com cache ETag em localStorage
  (`js/cache.js`). Sem rede e sem cache, usa a `data/grade.json` embutida no APK (`gradeReserva`). O fetch passa
  pelo `CapacitorHttp` (nativo), então não precisa de CORS no servidor; a CSP da cópia já inclui a origem.

## Release assinado e distribuição de teste

**Decisão (2026-12-06):** o dono testou as duas variantes no celular e o YouTube tocou nas duas. A
variante **local** é a oficial: só ela sai em release assinado. A `remota` continua só como APK
debug do CI.

- **Keystore:** fica fora do repositório, em `/root/.sintoniza-keys/` na VPS (pasta 700, arquivos 600):
  `sintoniza-release.jks` (PKCS12, RSA 4096, alias `sintoniza`, validade de 30 anos) e
  `senhas.txt`. **Perder esse arquivo impede atualizar o app na Play Store**: guardar uma cópia
  fora da VPS. No GitHub ele chega como os secrets `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`.
- **Assinatura:** `app/android/app/build.gradle` só assina quando `ANDROID_KEYSTORE_FILE` existe
  no ambiente. Localmente, sem essa variável, o release sai assinado com a chave de **debug** (só para instalar em teste).
- **Workflow (push na main, ou manual sem publicar):** o job `apk` também gera o APK e o AAB release
  assinados (com R8; só o **APK** é guardado e publicado, porque o AAB embute o mapping do R8 —
  ver `docs/protecao.md`), só da variante `local`, com `versionCode` = número do run e
  `versionName` = `AAAA.MM.DD-<sha7>`. Os artefatos ficam em `sintoniza-play-release-*`. O job
  `release` cria a pré-release `teste-<AAAA-MM-DD>-<run>`; o run entra no nome para não colidir
  com vários pushes no mesmo dia.
- **Download direto:** `deploy/publicar-apk.sh`, rodado pelo coordenador, pega a pré-release
  `teste-*` mais recente com `gh` e grava em `/var/www/sintoniza-app/` os arquivos
  `sintoniza-play-local.apk` e `index.html` (pt-BR, com versão, data
  e instruções). A troca é atômica. Servir essa pasta exige um bloco no Caddyfile, que é decisão do
  coordenador.
- **Publicação do site:** `deploy/publicar.sh` lê a lista do que não é site de
  `deploy/rsync-excluir.txt` (app, plugins, package*, README, `_headers` e outros). Esse é o único
  lugar dessa lista, coberto por `scripts/test_publicar.py`.
## Continuar de onde parou e aviso de favoritos

- **Continuar de onde parou** (site e app, `js/continuar.js`): guarda só o id do último canal
  (`sintoniza:ultimoCanal`). Ao abrir: deep link (`?canal=` / `sintoniza://canal/…`) >
  último canal > 1º canal (`?tv=1` só liga o layout TV). Aberto a frio por deep link, não mostra o "Voltando…". No modo kids só retoma canal kids; canal que saiu da grade cai no padrão. Mostra
  "Voltando ao Canal N — Nome" na linha de aviso abaixo do player (nada sobre o iframe).
- **Aviso de favoritos** (só no app, opt-in, `js/nativo/favoritos-nativos.js`): chave no guia, abaixo dos filtros,
  desligada por padrão; `POST_NOTIFICATIONS` só é pedida ao ligar. Ao abrir/voltar ao app e ao mudar favoritos,
  cancela os avisos de favorito pendentes e agenda os próximos inícios de programa (24 h; até 20; 1 por canal a
  cada 3 h; nada entre 22h e 8h; nunca canais kids nem modo kids; canais em live ficam de fora). Ids estáveis:
  sem duplicar. Toque abre o canal pelo mesmo caminho dos deep links (`links.js`). No navegador a chave não aparece.
- Testes: `tests/continuar.test.mjs` (regras), `tests/ui-continuar.mjs` (Playwright, app simulado),
  smoke do emulador passo f (pendentes do tipo `favorito` + `dumpsys alarm`).

## Widget "Agora no Sintoniza" (tela inicial)

- Tamanhos 4x1 (canal + programa no ar + barra do programa) e 4x2 (soma o próximo). Claro/escuro seguem o
  sistema (`values-night`). Não existe na Android TV (`values-television/widget.xml` desliga o provider).
- Dados: ao sintonizar (e ao voltar para o app) o WebView grava um resumo pequeno do canal com os programas
  das próximas 12 h (`js/nativo/widget.js`) no plugin próprio `Widget` (`WidgetPlugin.java`, SharedPreferences).
  O widget (`widget/AgoraWidget.java`) **não usa rede**: escolhe o programa pelo horário e agenda a próxima troca
  com `AlarmManager.set(RTC)` (inexato, não acorda o aparelho; sem permissão de alarme exato). Sem resumo ou
  com o resumo vencido: "Abra o app para sintonizar".
- Toque: abre o app no canal pelo deep link `sintoniza://canal/<n>` (o mesmo de `js/nativo/links.js`).
  CH−/CH+ ficaram de fora: em 4x1 poluíam a faixa e trocariam de canal sem o app (o resumo só tem um canal).
- Teste: `ResumoTest.java` (`./gradlew testDebugUnitTest`), `tests/widget.test.mjs` e o passo g) de
  `app/scripts/smoke-nativo.sh` (põe o widget na tela inicial pelo `requestPinAppWidget`, confere o alarme,
  tira as fotos claro/escuro e toca no widget para conferir o canal aberto).
