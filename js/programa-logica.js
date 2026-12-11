// Página por programa (/p/<videoId>/): lógica pura, usada no publicar (scripts/gerar-programas.mjs) e no cliente
// (js/programa.js calcula o próximo horário a partir da grade, sem chamar a API do YouTube).
const validos = (canal) => (canal?.episodios ?? []).filter((e) => e.embeddable !== false && e.duracao > 0);
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Programas da grade atual: videoId → { videoId, titulo, criador, canais: [ids] } (só episódios válidos; lives ficam de fora). */
export function programasDaGrade(grade) {
  const m = new Map();
  for (const c of grade?.canais ?? []) {
    if (c.live?.noAr && c.live.videoId) continue; // canal em live 24h: os episódios são só reserva, não passam na grade
    for (const e of validos(c)) {
      if (!VIDEO_ID.test(e.videoId ?? '')) continue;
      const p = m.get(e.videoId) ?? { videoId: e.videoId, titulo: String(e.titulo ?? ''), criador: String(e.canal ?? ''), canais: [] };
      if (!p.canais.includes(c.id)) p.canais.push(c.id);
      m.set(e.videoId, p);
    }
  }
  return m;
}

/** Próxima exibição do vídeo em qualquer canal da grade: { canalId, inicio, fim, agora } (agora = está passando), ou null. */
export function proximaExibicao(grade, videoId, agoraMs) {
  const epocaMs = Date.parse(grade?.epoca);
  if (!Number.isFinite(epocaMs)) return null;
  let melhor = null;
  for (const c of grade.canais ?? []) {
    if (c.live?.noAr && c.live.videoId) continue; // canal em live 24h: a grade de episódios não está no ar
    const eps = validos(c); const T = eps.reduce((s, e) => s + e.duracao, 0) * 1000;
    if (!T) continue;
    const base = epocaMs + (c.deslocamento ?? 0) * 1000;
    const ciclo = base + Math.floor((agoraMs - base) / T) * T;
    let off = 0;
    for (const e of eps) {
      const dur = e.duracao * 1000;
      if (e.videoId === videoId) {
        let ini = ciclo + off; if (ini + dur <= agoraMs) ini += T;
        const x = { canalId: c.id, inicio: ini, fim: ini + dur, agora: ini <= agoraMs };
        if (!melhor || (x.agora && !melhor.agora) || (x.agora === melhor.agora && x.inicio < melhor.inicio)) melhor = x;
      }
      off += dur;
    }
  }
  return melhor;
}

/** Programas que passam (ou estão no ar) entre agoraMs e agoraMs + dias: mesmo formato de programasDaGrade. */
export function programasNaJanela(grade, agoraMs, dias = 3) {
  const todos = programasDaGrade(grade), m = new Map();
  const epocaMs = Date.parse(grade?.epoca);
  if (!Number.isFinite(epocaMs)) return m;
  const fimJanela = agoraMs + dias * 86_400_000;
  for (const c of grade.canais ?? []) {
    if (c.live?.noAr && c.live.videoId) continue;
    const vs = validos(c), T = vs.reduce((s, e) => s + e.duracao, 0) * 1000;
    if (!T) continue;
    const base = epocaMs + (c.deslocamento ?? 0) * 1000;
    let ini = base + Math.floor((agoraMs - base) / T) * T;
    for (const e of vs) {
      const dur = e.duracao * 1000;
      // primeira exibição que ainda não terminou (no ciclo atual ou no próximo)
      const inicio = ini + dur <= agoraMs ? ini + T : ini;
      if (inicio < fimJanela && todos.has(e.videoId)) {
        const p = m.get(e.videoId) ?? { ...todos.get(e.videoId), canais: [] };
        if (!p.canais.includes(c.id)) p.canais.push(c.id);
        m.set(e.videoId, p);
      }
      ini += dur;
    }
  }
  return m;
}
