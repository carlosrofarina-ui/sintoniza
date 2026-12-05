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

- Job `apk` (PR, push na main, semanal, manual): `npm test` do app, cópia, `cap sync`, ícone/splash
  provisórios via `@capacitor/assets` a partir de `img/icone-512.png`, `assembleDebug`.
- Job `emulador` (mesmos gatilhos; ~10 min): API 34 x86_64 google_apis, instala o APK, abre o app
  e espera `yt-estado 1` (PLAYING) por até 180 s; publica `smoke-emulador-*` com `tela.png` e
  logcat. Se ficar lento demais em PR, restringir a `push` na main + `schedule`.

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

Run: https://github.com/carlosrofarina-ui/sintoniza/actions/runs/47582757899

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
que o vídeo toca no WebView.** Próximo passo possível: APK num aparelho real, ou o emulador do CI com saída pela VPS (exige
um proxy na VPS: decisão do dono).
