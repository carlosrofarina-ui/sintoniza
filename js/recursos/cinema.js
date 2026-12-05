// recurso:cinema — "Modo cinema": escurece e desfoca o resto da página e amplia o player.
// O véu (.cinema-veu) fica ATRÁS do player (z-index menor que .moldura/.barra-ctrl); nunca sobre o iframe.
// Sai com Esc, com o próprio botão ou tocando no véu. Montagem: js/app.js (comentário recurso:cinema).
import { acaoTecla, rotuloBotao } from './cinema-logica.js';

const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M2.5 9.5h-1M2.5 14.5h-1M21.5 9.5h1M21.5 14.5h1"/></svg>';

export function montarCinema({ t, barra = document.querySelector('.faixa-acoes') ?? document.querySelector('.barra-ctrl'), antesDe = document.getElementById('tela-cheia') }) {
  if (!barra) return null;
  const btn = document.createElement('button');
  Object.assign(btn, { id: 'cinema', type: 'button', className: 'botao botao-icone' });
  btn.innerHTML = SVG;
  if (antesDe?.parentElement === barra) barra.insertBefore(btn, antesDe); else barra.append(btn);
  const veu = document.createElement('div');
  veu.className = 'cinema-veu'; veu.hidden = true; veu.setAttribute('aria-hidden', 'true');
  document.body.append(veu);
  let ativo = false;
  // Fundo inerte enquanto ativo: teclado e leitores de tela ficam só no player e na barra.
  const manter = [document.querySelector('.moldura'), document.querySelector('.barra-ctrl'), barra, veu].filter(Boolean);
  const fundo = () => {
    const out = [];
    const raizes = manter.filter((m) => !manter.some((k) => k !== m && k.contains(m))); // não inertizar CH± dentro da moldura
    for (const m of raizes) for (let e = m; e && e !== document.body; e = e.parentElement)
      for (const irmao of e.parentElement.children) if (!manter.some((k) => irmao.contains(k)) && irmao.tagName !== 'SCRIPT') out.push(irmao);
    return [...new Set(out)];
  };
  let inertes = [];
  const aplicar = (v) => {
    ativo = v;
    document.body.classList.toggle('em-cinema', v);
    veu.hidden = !v;
    inertes.forEach((e) => { e.inert = false; });
    inertes = v ? fundo().filter((e) => !e.inert) : [];
    inertes.forEach((e) => { e.inert = true; });
    const r = rotuloBotao(v);
    btn.setAttribute('aria-pressed', r.pressed); btn.setAttribute('aria-label', t(r.chave)); btn.title = t(r.chave);
  };
  const alternar = () => { aplicar(!ativo); btn.focus(); };
  btn.addEventListener('click', alternar);
  veu.addEventListener('click', () => { aplicar(false); btn.focus(); });
  document.addEventListener('keydown', (e) => {
    const a = acaoTecla(e, ativo);
    if (!a) return;
    if (a === 'sair' && document.fullscreenElement) return; // Esc da tela cheia é do navegador
    e.preventDefault(); a === 'sair' ? (aplicar(false), btn.focus()) : alternar();
  });
  // Trava infantil: modo cinema sai antes de a trava abrir/ativar (senão o inert dos dois se cruzaria).
  document.addEventListener('click', (e) => { if (ativo && e.target.closest?.('#trava-kids')) aplicar(false); }, true);
  aplicar(false);
  return { alternar, ativo: () => ativo };
}
