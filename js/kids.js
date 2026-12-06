// Modo kids: filtros, prancha de Comunicação Alternativa (CAA) e portão parental.
export const CARTOES_CAA = [
  { id: 'agua', emoji: '💧' },
  { id: 'fome', emoji: '🍎' },
  { id: 'banheiro', emoji: '🚽' },
  { id: 'pausa', emoji: '✋' },
  { id: 'ajuda', emoji: '🙋' },
  { id: 'abraco', emoji: '🤗' },
  { id: 'sim', emoji: '👍' },
  { id: 'nao', emoji: '👎' },
];

/** Modo kids: só os canais infantis 100–102, nunca um canal +14. */
export const filtrarCanaisKids = (canais) => canais.filter((c) => c.kids === true && c.numero >= 100 && c.numero <= 199 && c.classificacao !== '14');

export function novoDesafio(rand = Math.random) {
  return { a: 2 + Math.floor(rand() * 7), b: 2 + Math.floor(rand() * 7) };
}

export const conferirPortao = ({ a, b }, resposta) => Number(String(resposta).trim()) === a + b;

export function falar(texto, idioma, synth = globalThis.speechSynthesis, Utter = globalThis.SpeechSynthesisUtterance) {
  if (!synth || !Utter) return false;
  synth.cancel();
  const u = new Utter(texto);
  u.lang = idioma; u.rate = 0.9;
  synth.speak(u);
  return true;
}
