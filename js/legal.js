// Páginas legais: idioma (pt-BR/es/en para rótulos) e e-mail de contato vindo do config.json.
import { escolherIdioma, traduzir, carregarDicionario } from './i18n.js';
import { CONFIG_PADRAO } from './config.js';
import { CHAVE_IDIOMA } from './grade-idioma.js';

let salvo = null; try { salvo = localStorage.getItem(CHAVE_IDIOMA); } catch { /* sem storage */ }
const idioma = ['es', 'en'].includes(document.documentElement.lang) ? document.documentElement.lang : escolherIdioma(location.search, navigator.languages ?? [], salvo);
if (idioma !== 'pt-BR') {
  document.querySelectorAll(`[data-href-${idioma}]`).forEach((a) => { a.href = a.getAttribute(`data-href-${idioma}`); });
  document.querySelectorAll('a[href="./"]').forEach((a) => { a.href = `./?lang=${idioma}`; });
}
const [dic, reserva] = await Promise.all([carregarDicionario(idioma), idioma === 'pt-BR' ? {} : carregarDicionario('pt-BR')]).catch(() => [{}, {}]);
document.querySelectorAll('[data-i18n]').forEach((e) => { const v = traduzir(dic, e.dataset.i18n, {}, reserva); if (v && v !== e.dataset.i18n) e.textContent = v; });
document.querySelectorAll('[data-i18n-aria]').forEach((e) => { const v = traduzir(dic, e.dataset.i18nAria, {}, reserva); if (v && v !== e.dataset.i18nAria) e.setAttribute('aria-label', v); });

let email = CONFIG_PADRAO.contato.email;
try { const r = await fetch('config.json', { cache: 'no-cache' }); if (r.ok) email = (await r.json())?.contato?.email || email; } catch { /* padrão */ }
document.querySelectorAll('[data-contato]').forEach((a) => {
  a.textContent = email;
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) a.href = `mailto:${email}`; else a.removeAttribute('href');
});
