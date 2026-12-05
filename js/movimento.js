// Microinterações do modo normal: luz que segue o cursor, revelação ao rolar, parallax do hero e
// transição "sintonia". Desligado em prefers-reduced-motion, no modo kids e com conforto sensorial.
const raiz = document.documentElement;
const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
const calmo = () => reduzido.matches || raiz.classList.contains('kids') || raiz.classList.contains('conforto');

/** Dispara a estática breve de troca de canal no elemento (sem efeito em modo calmo). */
export function sintonia(el) {
  if (!el || calmo()) return;
  el.classList.remove('sintonizando');
  void el.offsetWidth; // reinicia a animação
  el.classList.add('sintonizando');
  setTimeout(() => el.classList.remove('sintonizando'), 600);
}

function iniciar() {
  if (calmo()) return;
  raiz.classList.add('anima');

  // Revelação ao rolar
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  document.querySelectorAll('[data-revelar]').forEach((e) => io.observe(e));

  // Luz que segue o cursor (blocos do EPG e .brilho): só custom properties, lidas por um gradiente
  let alvo = null, px = 0, py = 0, pedido = 0;
  document.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    alvo = ev.target.closest?.('.bloco-texto, .brilho'); px = ev.clientX; py = ev.clientY;
    if (alvo && !pedido) pedido = requestAnimationFrame(() => {
      pedido = 0; if (!alvo) return;
      const r = alvo.getBoundingClientRect();
      alvo.style.setProperty('--mx', `${px - r.left}px`); alvo.style.setProperty('--my', `${py - r.top}px`);
    });
  }, { passive: true });

  // Parallax leve do hero (transform via custom property)
  const hero = document.querySelector('.hero-visual');
  if (hero) {
    let p2 = 0;
    addEventListener('scroll', () => { if (!p2) p2 = requestAnimationFrame(() => { p2 = 0; hero.style.setProperty('--rolagem', String(Math.min(scrollY, 900))); }); }, { passive: true });
  }
  reduzido.addEventListener('change', () => { if (reduzido.matches) raiz.classList.remove('anima'); });
}

iniciar();
