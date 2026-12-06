// nativo:widget — resumo pequeno para o widget "Agora no Sintoniza" da tela inicial do Android.
// O WebView grava o resumo no plugin próprio Widget (app/android/.../plugins/WidgetPlugin.java →
// SharedPreferences); o widget só lê esse resumo (sem rede) e troca de programa sozinho pelos horários.
// No navegador é no-op.
import { programacao } from '../agenda.js';
import { chamar } from './cap.js';

export const VERSAO_RESUMO = 1;
const JANELA_MS = 12 * 3600_000, MAX_PROGRAMAS = 16, MAX_TITULO = 80;
const curto = (s) => { const x = String(s ?? '').trim(); return x.length > MAX_TITULO ? x.slice(0, MAX_TITULO - 1) + '…' : x; };

/**
 * Resumo do canal para o widget: o programa no ar e os seguintes nas próximas 12 h (no máx. 16),
 * para o widget avançar sozinho mesmo sem o app aberto. null se o canal não tem programação.
 */
export function resumoWidget(canal, epocaMs, agoraMs) {
  if (!canal || !Number.isFinite(epocaMs)) return null;
  const blocos = programacao(canal, epocaMs, agoraMs, agoraMs + JANELA_MS).slice(0, MAX_PROGRAMAS);
  if (!blocos.length) return null;
  return {
    v: VERSAO_RESUMO,
    canal: { id: String(canal.id), numero: Number(canal.numero), nome: curto(canal.nome) },
    link: `sintoniza://canal/${canal.numero}`,
    programas: blocos.map((b) => ({ titulo: curto(b.episodio.titulo), inicio: b.inicio, fim: b.fim, ...(b.live ? { live: true } : {}) })),
    geradoEm: agoraMs,
  };
}

/** Programa no ar e o seguinte, pelo horário (mesma regra do widget nativo; usada nos testes). */
export function agoraEDepois(resumo, agoraMs) {
  const ps = (resumo?.programas ?? []).filter((p) => p.fim > agoraMs);
  return { agora: ps[0] ?? null, depois: ps[1] ?? null };
}

export function criarWidget(widget) {
  let ultimo = '';
  return {
    disponivel: Boolean(widget),
    /** Grava o resumo (ignora repetição idêntica do mesmo canal no mesmo programa). */
    gravar(resumo) {
      if (!widget || !resumo) return undefined;
      const chave = `${resumo.canal.id}|${resumo.programas[0]?.inicio}`;
      if (chave === ultimo) return undefined;
      ultimo = chave;
      return chamar(widget, 'salvar', { resumo: JSON.stringify(resumo) });
    },
  };
}
