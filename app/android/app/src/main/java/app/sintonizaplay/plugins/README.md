# Plugins nativos locais (ponto de extensão — W2)

Plugins Capacitor próprios do app entram neste pacote (`app.sintonizaplay.plugins`).
Para registrar um plugin local, chame `registerPlugin(MeuPlugin.class)` em
`MainActivity.onCreate` **antes** de `super.onCreate(...)`. Plugins de npm entram em
`app/package.json` (`dependencies` + `capacitorPlugins.lista`) e são registrados pelo
`npx cap sync`. No JS do site, use só por detecção:
`window.Capacitor?.isNativePlatform?.()` — no navegador é no-op.
