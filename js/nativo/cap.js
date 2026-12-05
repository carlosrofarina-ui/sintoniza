// nativo:cap — detecção do Capacitor e chamada segura de plugins (sem dependências).
export const ehNativo = (cap = globalThis.Capacitor) => Boolean(cap?.isNativePlatform?.());
/** Plugin pelo nome, ou null (navegador, ou plugin não instalado no APK). */
export const plugin = (nome, cap = globalThis.Capacitor) => (ehNativo(cap) && cap.Plugins?.[nome]) || null;
/** Chama um método de plugin sem nunca lançar (o site não pode quebrar por causa do nativo). */
export async function chamar(p, metodo, ...args) {
  try { return await p?.[metodo]?.(...args); } catch { return undefined; }
}
