// recurso:audiencia — "pessoas vendo agora".
//
// ATENÇÃO: o número é SIMULADO (decisão do dono do produto): um valor aleatório
// entre 4 e 103 por canal. Não existe contador real ainda.
//
// Interface estável: obterAudiencia(canalId, agora) → inteiro em [4, 103].
// Para trocar por um contador real depois, mantenha a mesma assinatura (ou faça
// a UI aguardar uma versão assíncrona) e substitua só o corpo deste módulo; a UI
// (js/recursos/zapping.js) não conhece os detalhes do cálculo.
//
// Como funciona (determinístico, sem estado, sem rede):
// - o tempo é quantizado em passos de INTERVALO_MS (15 s): o valor só muda na virada do passo;
// - um "nível" suave por canal (duas senoides com fases/periodos semeados pelo id do canal)
//   anda menos de 1 pessoa por passo, então fica estável por vários minutos (JANELA_MS);
// - um ruído de −1..+1 semeado por (canal, passo) dá a oscilação viva;
// - nível + ruído juntos variam no máximo ±3 por passo e o resultado é limitado a 4..103.
// Mesmo canal + mesmo instante ⇒ mesmo número em qualquer aba ou após recarregar.

export const AUDIENCIA_MIN = 4;
export const AUDIENCIA_MAX = 103;
export const INTERVALO_MS = 15_000;
export const JANELA_MS = 5 * 60_000;

const CENTRO = (AUDIENCIA_MIN + AUDIENCIA_MAX) / 2;
const AMPLITUDE = (AUDIENCIA_MAX - AUDIENCIA_MIN) / 2;

function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
// mistura (semente, n) → [0, 1)
function aleatorio(semente, n) {
  let x = (semente ^ Math.imul(n | 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function obterAudiencia(canalId, agora = Date.now()) {
  const s = hash(String(canalId ?? ''));
  const passo = Math.floor((Number.isFinite(agora) ? agora : 0) / INTERVALO_MS);
  // períodos em passos: 4–6 h e 80–120 min ⇒ deriva < 0,6 pessoa por passo (arredondado: ≤ 1)
  const p1 = 960 + Math.floor(aleatorio(s, 1) * 480), p2 = 320 + Math.floor(aleatorio(s, 2) * 160);
  const f1 = aleatorio(s, 3) * 2 * Math.PI, f2 = aleatorio(s, 4) * 2 * Math.PI;
  const nivel = CENTRO + AMPLITUDE * (0.6 * Math.sin((2 * Math.PI * (passo % p1)) / p1 + f1) + 0.4 * Math.sin((2 * Math.PI * (passo % p2)) / p2 + f2));
  const ruido = Math.floor(aleatorio(s, passo) * 3) - 1;
  return Math.min(AUDIENCIA_MAX, Math.max(AUDIENCIA_MIN, Math.round(nivel) + ruido));
}
