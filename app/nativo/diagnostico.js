// Só no app (copiado para www/ por scripts/copiar-site.mjs, nunca vai para o site).
// Escuta as mensagens que o iframe do YouTube envia ao pai e registra o estado do player
// no console — o Capacitor repassa ao logcat (tag Capacitor/Console). Smoke test do CI
// procura "[sintoniza-app] yt-estado 1" (1 = PLAYING).
if (window.Capacitor?.isNativePlatform?.()) {
  let ultimo = null;
  window.addEventListener('message', (ev) => {
    if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(ev.origin)) return;
    let d; try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch { return; }
    const estado = d?.info?.playerState;
    if (typeof estado === 'number' && estado !== ultimo) { ultimo = estado; console.log(`[sintoniza-app] yt-estado ${estado}`); }
    if (d?.event === 'onError') console.log(`[sintoniza-app] yt-erro ${d.info}`);
  });
  console.log(`[sintoniza-app] casca ${location.origin}`);
}
