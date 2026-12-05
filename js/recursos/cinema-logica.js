// recurso:cinema — lógica pura (testada em tests/recursos-cinema.test.mjs).
const CAMPOS = 'input, select, textarea, [contenteditable=""], [contenteditable="true"]';

/** Ação de teclado: 'sair' (Esc com o modo ativo), 'alternar' (Alt+Shift+C fora de campo) ou null. */
export function acaoTecla(e, ativo) {
  if (e.key === 'Escape') return ativo ? 'sair' : null;
  if (e.code === 'KeyC' && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.target?.closest?.(CAMPOS)) return 'alternar';
  return null;
}

/** Rótulo (chave i18n) e aria-pressed do botão para o estado. */
export const rotuloBotao = (ativo) => ({ chave: ativo ? 'player.cinemaSair' : 'player.cinema', pressed: String(ativo) });
