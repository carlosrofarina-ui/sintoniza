// Página por programa (/p/<videoId>/): calcula no cliente o próximo horário em que o programa passa, a partir da
// grade publicada (data/grade.json ou grade-es.json), e aponta "Assistir no canal" para esse canal. Sem API do YouTube.
import { proximaExibicao } from './programa-logica.js';

const TX = {
  'pt-BR': { agora: (c) => `Passando agora no ${c}`, em: (q, c) => `${q} no ${c}`, nada: 'Fora da programação nos próximos dias.', canal: (n, nome) => `Canal ${n} ${nome}`, hoje: 'hoje', amanha: 'amanhã', as: 'às' },
  es: { agora: (c) => `Al aire ahora en el ${c}`, em: (q, c) => `${q} en el ${c}`, nada: 'Fuera de la programación en los próximos días.', canal: (n, nome) => `Canal ${n} ${nome}`, hoje: 'hoy', amanha: 'mañana', as: 'a las' },
  en: { agora: (c) => `On air now on ${c}`, em: (q, c) => `${q} on ${c}`, nada: 'Not on the schedule in the next few days.', canal: (n, nome) => `Channel ${n} ${nome}`, hoje: 'today', amanha: 'tomorrow', as: 'at' },
};

async function iniciar() {
  const main = document.getElementById('programa'); if (!main) return;
  const idioma = TX[main.dataset.idioma] ? main.dataset.idioma : 'pt-BR', x = TX[idioma];
  const txt = document.getElementById('prog-quando-txt');
  let grade;
  try { const r = await fetch(`/data/${idioma === 'pt-BR' ? 'grade' : `grade-${idioma}`}.json`, { cache: 'no-cache' }); if (!r.ok) return; grade = await r.json(); } catch { return; }
  const agora = Date.now();
  const p = proximaExibicao(grade, main.dataset.video, agora);
  if (!p) { txt.textContent = x.nada; return; }
  const c = grade.canais.find((k) => k.id === p.canalId);
  const nomeCanal = x.canal(c.numero, c.nome);
  if (p.agora) txt.textContent = x.agora(nomeCanal);
  else {
    const hora = new Intl.DateTimeFormat(idioma, { hour: '2-digit', minute: '2-digit' }).format(p.inicio);
    const dia = (d) => new Date(d).toDateString();
    const quando = dia(p.inicio) === dia(agora) ? `${x.hoje} ${x.as} ${hora}`
      : dia(p.inicio) === dia(agora + 86_400_000) ? `${x.amanha} ${x.as} ${hora}`
        : `${new Intl.DateTimeFormat(idioma, { weekday: 'long', day: 'numeric', month: 'short' }).format(p.inicio)} ${x.as} ${hora}`;
    txt.textContent = x.em(quando.charAt(0).toUpperCase() + quando.slice(1), nomeCanal);
  }
  const a = document.getElementById('prog-assistir');
  if (a) a.href = idioma === 'pt-BR' ? `/?canal=${encodeURIComponent(c.id)}` : `/?lang=${idioma}&canal=${encodeURIComponent(c.id)}`;
}
iniciar();
