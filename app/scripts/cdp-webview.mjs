#!/usr/bin/env node
// Avalia uma expressão JS no WebView do app via Chrome DevTools Protocol (adb forward já feito).
// Uso: node cdp-webview.mjs <porta> '<expressão; pode ser async>'  → imprime o valor em JSON; exit 1 se lançar.
// Precisa de Node 22 (WebSocket global). Sem dependências.
const [porta = '9222', expr = 'document.title'] = process.argv.slice(2);

export async function avaliar(porta, expr, timeoutMs = 30_000) {
  const alvos = await (await fetch(`http://127.0.0.1:${porta}/json`)).json();
  const pagina = alvos.find((a) => a.type === 'page' && /^https:\/\/localhost/.test(a.url)) ?? alvos.find((a) => a.type === 'page');
  if (!pagina) throw new Error('nenhuma página no WebView: ' + JSON.stringify(alvos.map((a) => a.url)));
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = () => erro(new Error('websocket do CDP falhou')); });
  try {
    const resp = await new Promise((ok, erro) => {
      const t = setTimeout(() => erro(new Error(`timeout ${timeoutMs} ms`)), timeoutMs);
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { clearTimeout(t); ok(d); } };
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true } }));
    });
    if (resp.error) throw new Error(JSON.stringify(resp.error));
    if (resp.result.exceptionDetails) throw new Error(resp.result.exceptionDetails.exception?.description ?? resp.result.exceptionDetails.text);
    return resp.result.result.value;
  } finally { ws.close(); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { console.log(JSON.stringify(await avaliar(porta, expr))); }
  catch (e) { console.error('CDP:', e.message); process.exit(1); }
}
