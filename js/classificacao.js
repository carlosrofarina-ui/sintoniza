// Classificação etária dos canais (campo "classificacao" da grade, vindo de data/moderacao.json).
export const eh14 = (c) => c?.classificacao === '14';

/** Selo visual "+14". O texto completo fica no title; leitores de tela usam o rótulo do contêiner. */
export function seloIdade(t, doc = document) {
  const s = doc.createElement('span');
  s.className = 'selo-14'; s.textContent = t('classificacao.selo14'); s.title = t('classificacao.rotulo14');
  return s;
}
