// nativo:lembretes — os lembretes do EPG viram notificações locais agendadas
// (@capacitor/local-notifications): disparam com o app fechado. No navegador (plugin null) é no-op
// e o recurso de lembretes segue com Notification/toast (js/recursos/lembretes.js).
import { chamar } from './cap.js';
import { ANTECEDENCIA_MS } from '../recursos/lembretes-logica.js';

/** id inteiro estável (32 bits, positivo) para "canal@inicio". */
export function idNotificacao(texto) {
  let h = 0;
  for (const c of String(texto)) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0;
  return (h & 0x7fffffff) || 1;
}

export function notificacoes(lista, t, agora = Date.now()) {
  return lista.filter((l) => !l.avisado && l.inicio - ANTECEDENCIA_MS > agora).map((l) => ({
    id: idNotificacao(l.id),
    title: t('lembretes.notificacaoTitulo'),
    body: t('lembretes.emMinutos', { titulo: l.titulo, canal: l.canal, min: ANTECEDENCIA_MS / 60_000 }),
    schedule: { at: new Date(l.inicio - ANTECEDENCIA_MS), allowWhileIdle: true },
    extra: { canalId: l.canalId, lembrete: l.id },
  }));
}

export function criarLembretesNativos(ln, { t, sintonizar }) {
  if (!ln) return { ativo: false, sincronizar: async () => {}, pedirPermissao: async () => false };
  let agendados = [];
  ln.addListener?.('localNotificationActionPerformed', (a) => {
    const extra = a?.notification?.extra;
    if (extra?.tipo === 'favorito') return; // avisos de favorito: js/nativo/favoritos-nativos.js
    if (extra?.canalId) sintonizar(extra.canalId);
  });
  return {
    ativo: true,
    async pedirPermissao() {
      const r = await chamar(ln, 'requestPermissions');
      return r?.display === 'granted';
    },
    /** Reflete a lista inteira: cancela os nossos agendados e agenda os pendentes. */
    async sincronizar(lista, agora = Date.now()) {
      if (agendados.length) await chamar(ln, 'cancel', { notifications: agendados.map((id) => ({ id })) });
      const ns = notificacoes(lista, t, agora);
      agendados = ns.map((n) => n.id);
      if (ns.length) await chamar(ln, 'schedule', { notifications: ns });
    },
  };
}
