// axe só no estado final da revelação [data-revelar].
// O rodapé e outras seções têm [data-revelar] (js/movimento.js): ao entrar na viewport ganham .visivel e sobem de
// opacidade 0 → 1 em 0,7 s. Se o axe roda no meio disso, mede a cor já misturada com o fundo e acusa color-contrast
// falso (a 0,5 o rodapé "falha"; a 0 e a 1 passa). Era a falha intermitente do job dist em "lembretes" (main 8cba4d8).
// Espera por CONDIÇÃO, não por tempo:
//  1. todo [data-revelar] dentro da zona em que o IntersectionObserver dispara já tem .visivel (o observador é
//     assíncrono: depois de rolar, a revelação pode ainda nem ter começado);
//  2. nenhuma transição de opacidade em andamento (são finitas; a da barra de progresso, de largura, que recomeça a
//     cada segundo, e as animações infinitas, CSSAnimation, ficam de fora).
export async function esperarTransicoes(p, { limiteMs = 5000 } = {}) {
  await p.evaluate(async (limite) => {
    const fim = Date.now() + limite;
    const quadro = () => new Promise((r) => requestAnimationFrame(r));
    // mesma geometria do observador em js/movimento.js (rootMargin 0 0 -8% 0)
    const naZona = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight * 0.92; };
    const revelando = () => document.documentElement.classList.contains('anima')
      && [...document.querySelectorAll('[data-revelar]:not(.visivel)')].some(naZona);
    const opacidade = () => document.getAnimations().filter((a) => a instanceof CSSTransition && a.transitionProperty === 'opacity'
      && a.playState !== 'finished' && a.playState !== 'idle');
    while (Date.now() < fim) {
      await quadro();
      if (revelando()) continue;
      const ts = opacidade();
      if (!ts.length) break;
      await Promise.race([Promise.all(ts.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, Math.max(0, fim - Date.now())))]);
    }
    await quadro(); await quadro();
  }, limiteMs).catch(() => {});
}
