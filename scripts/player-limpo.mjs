// Conformidade com as Políticas de Desenvolvedor da API do YouTube: nada visível pode ficar sobre
// qualquer parte do player incorporado. Amostra uma grade de pontos no retângulo do iframe e usa
// document.elementsFromPoint: qualquer coisa acima do iframe na pilha (inclusive ::before/::after de
// ancestrais, que aparecem como o próprio ancestral) é sobreposição.
// Roda em contexto com bypassCSP (injeta um <style> que liga pointer-events em tudo, senão overlays
// com pointer-events:none passariam despercebidos).

/** @returns {Promise<string[]>} descrições dos elementos sobre o player (vazio = ok). */
export async function sobreposicoes(p) {
  await p.addStyleTag({ content: '*, *::before, *::after { pointer-events: auto !important; }' });
  return p.evaluate(() => {
    const alvo = document.querySelector('.tela-video iframe') ?? document.querySelector('#player');
    if (!alvo) return document.querySelector('.moldura') ? ['player não encontrado'] : []; // página sem player (ex.: saude.html)
    const r = alvo.getBoundingClientRect();
    const s = getComputedStyle(alvo);
    // iframe oculto/removido (troca de canal, "sem sinal"): não há player visível para cobrir
    if (!r.width || !r.height || s.visibility === 'hidden' || !alvo.checkVisibility({ visibilityProperty: true })) return [];
    const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].join('.') : '');
    const achados = new Set();
    const N = 9, M = 6;
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const x = r.left + 14 + (r.width - 28) * i / (N - 1), y = r.top + 14 + (r.height - 28) * j / (M - 1); // fora do raio dos cantos arredondados
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue; // fora da janela: não visível agora
      const pilha = document.elementsFromPoint(x, y);
      const k = pilha.indexOf(alvo);
      // iframe ausente no ponto: o que estiver no topo o cobre (exceto quando o ponto é clipado e cai num ancestral)
      const acima = k === -1 ? pilha.slice(0, 1).filter((e) => !e.contains(alvo)) : pilha.slice(0, k);
      for (const e of acima) if (!alvo.contains(e)) achados.add(desc(e) + (e.contains(alvo) ? ' (pseudo-elemento/fundo acima do player)' : ''));
    }
    return [...achados];
  });
}
