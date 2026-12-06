// nativo:favoritos — "Avisar quando começar um programa nos meus favoritos" (só no app, opt-in).
// Agenda notificações locais dos próximos inícios de programa dos canais favoritos (~24 h), com limites
// contra spam: no máximo `max` no total, 1 por canal a cada `intervaloMs`, nada no silêncio (22h–8h).
// Nunca para canais kids nem no modo kids. Toque abre o canal pelo mesmo caminho dos deep links (links.js).
import { chamar } from './cap.js';
import { canalDoLink } from './links.js';
import { idNotificacao } from './lembretes-nativos.js';
import { programacao, emLive } from '../agenda.js';

export const ID_TIPO = 'favorito';
const H = 3600_000;
export const PADRAO = { horizonteMs: 24 * H, max: 20, intervaloMs: 3 * H, silencio: { de: 22, ate: 8 } };

const silencioso = (ms, { de, ate }) => { const h = new Date(ms).getHours(); return de > ate ? (h >= de || h < ate) : (h >= de && h < ate); };

/** Lógica pura: [{ canalId, numero, nome, titulo, inicio }] em ordem de início. */
export function escolherAvisos({ canais, favoritos, epocaMs, agora, ...o }) {
  const { horizonteMs, max, intervaloMs, silencio } = { ...PADRAO, ...o };
  const fav = new Set(favoritos);
  const todos = [];
  for (const c of canais) {
    if (!fav.has(c.id) || c.kids || emLive(c)) continue;
    let ultimo = -Infinity;
    for (const b of programacao(c, epocaMs, agora, agora + horizonteMs)) {
      if (b.inicio <= agora || b.inicio > agora + horizonteMs || silencioso(b.inicio, silencio) || b.inicio - ultimo < intervaloMs) continue;
      ultimo = b.inicio;
      todos.push({ canalId: c.id, numero: c.numero, nome: c.nome, titulo: b.episodio.titulo, inicio: b.inicio });
    }
  }
  return todos.sort((a, b) => a.inicio - b.inicio).slice(0, max);
}

export function criarAvisosFavoritos(ln, { t, sintonizar, canais }) {
  if (!ln) return { disponivel: false, sincronizar: async () => {}, pedirPermissao: async () => false };
  ln.addListener?.('localNotificationActionPerformed', (a) => {
    const extra = a?.notification?.extra;
    if (extra?.tipo !== ID_TIPO) return; // lembretes do EPG têm o próprio tratamento
    const id = canalDoLink(extra.url, canais());
    if (id) sintonizar(id);
  });
  return {
    disponivel: true,
    async pedirPermissao() { return (await chamar(ln, 'requestPermissions'))?.display === 'granted'; },
    /** Cancela os avisos de favorito pendentes e, se ligado, agenda de novo (ids estáveis: sem duplicar). */
    async sincronizar({ ligado, favoritos, epocaMs, agora = Date.now() }) {
      const pend = (await chamar(ln, 'getPending'))?.notifications ?? [];
      const nossos = pend.filter((n) => n.extra?.tipo === ID_TIPO).map((n) => ({ id: n.id }));
      if (nossos.length) await chamar(ln, 'cancel', { notifications: nossos });
      if (!ligado) return;
      const ns = escolherAvisos({ canais: canais(), favoritos, epocaMs, agora }).map((a) => ({
        id: idNotificacao(`${ID_TIPO}:${a.canalId}@${a.inicio}`),
        title: t('favAviso.titulo', { numero: a.numero, nome: a.nome }),
        body: t('favAviso.corpo', { titulo: a.titulo }),
        schedule: { at: new Date(a.inicio), allowWhileIdle: true },
        extra: { tipo: ID_TIPO, canalId: a.canalId, url: `sintoniza://canal/${a.numero}` },
      }));
      if (ns.length) await chamar(ln, 'schedule', { notifications: ns });
    },
  };
}
