// Cálculos puros da grade de horários (sem DOM): eixo do tempo, posições, dias e janelas visíveis.
export const MEIA_HORA = 30 * 60_000;
const DIA = 24 * 3600_000;

/** Início da meia hora local que contém `ms`. */
export function alinharMeiaHora(ms) {
  const d = new Date(ms);
  d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0);
  return d.getTime();
}

/** Instantes das marcas de 30 min dentro de [deMs, ateMs). */
export function marcas(deMs, ateMs) {
  const r = [];
  let m = alinharMeiaHora(deMs);
  if (m < deMs) m += MEIA_HORA;
  for (; m < ateMs; m += MEIA_HORA) r.push(m);
  return r;
}

/** Posição em px de um bloco dentro do dia [diaIni, diaFim), recortado; null se fora. */
export function posicao(bloco, diaIni, diaFim, pxPorMin) {
  const a = Math.max(bloco.inicio, diaIni), b = Math.min(bloco.fim, diaFim);
  if (b <= a) return null;
  return { x: ((a - diaIni) / 60_000) * pxPorMin, w: ((b - a) / 60_000) * pxPorMin };
}

export function estadoBloco(bloco, agoraMs) {
  if (agoraMs < bloco.inicio) return 'futuro';
  return agoraMs < bloco.fim ? 'atual' : 'passado';
}

export function progresso(bloco, agoraMs) {
  const p = (agoraMs - bloco.inicio) / (bloco.fim - bloco.inicio);
  return Math.min(1, Math.max(0, p));
}

export function inicioDoDia(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime();
}

/** Abas de dia: hoje + `n - 1` dias, rotuladas via Intl no idioma ativo.
 *  folgaFimMs (TV): "hoje" cobre pelo menos [agora − folga, agora + folga], para o agora poder ficar no
 *  centro também logo depois e logo antes da meia-noite. */
export function diasGuia(agoraMs, idioma, rotuloHoje, n = 3, folgaFimMs = 0) {
  const fmt = new Intl.DateTimeFormat(idioma, { weekday: 'short', day: 'numeric' });
  const dias = [];
  let ini = inicioDoDia(agoraMs);
  for (let i = 0; i < n; i++) {
    const fim = inicioDoDia(ini + DIA + 3 * 3600_000); // robusto a horário de verão
    dias.push({ inicioMs: i === 0 ? Math.min(ini, agoraMs - folgaFimMs) : ini, fimMs: i === 0 ? Math.max(fim, agoraMs + folgaFimMs) : fim, rotulo: i === 0 ? rotuloHoje : fmt.format(new Date(ini)) });
    ini = fim;
  }
  return dias;
}

/** Linhas [de, ate) a renderizar para um scroll vertical. */
export function faixaVisivel(scrollTop, alturaVista, alturaLinha, total, folga = 3) {
  const de = Math.max(0, Math.floor(scrollTop / alturaLinha) - folga);
  const ate = Math.min(total, Math.ceil((scrollTop + alturaVista) / alturaLinha) + folga);
  return { de, ate };
}

/** Índice do bloco que contém `ms` (ou o último antes dele); -1 se vazio. */
export function blocoNoTempo(blocos, ms) {
  if (!blocos.length) return -1;
  let i = blocos.findIndex((b) => ms >= b.inicio && ms < b.fim);
  if (i >= 0) return i;
  i = blocos.findIndex((b) => b.inicio > ms);
  return i === -1 ? blocos.length - 1 : Math.max(0, i - 1);
}
