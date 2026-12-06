// axe só no estado final das transições CSS.
// O rodapé e outras seções têm [data-revelar] (js/movimento.js): ao entrar na viewport, sobem de opacidade 0 → 1 em
// 0,7 s. Se o axe roda no meio disso, mede a cor já misturada com o fundo e acusa color-contrast falso (a 0,5 o
// rodapé "falha"; a 0 e a 1 passa). Era a falha intermitente do job dist em "lembretes" (main 8cba4d8).
// Espera toda CSSTransition em andamento terminar e mais dois quadros. Animações infinitas (pulso do "ao vivo")
// são CSSAnimation e ficam de fora.
export async function esperarTransicoes(p, { limiteMs = 3000 } = {}) {
  await p.evaluate(async (limite) => {
    const fim = Date.now() + limite;
    while (Date.now() < fim) {
      const ts = document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState === 'running');
      if (!ts.length) break;
      await Promise.race([Promise.all(ts.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, fim - Date.now()))]);
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, limiteMs).catch(() => {});
}
