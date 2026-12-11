// Canal anterior: alterna entre os 2 últimos canais sintonizados (como o "último canal" do controle da TV).
// Só volta se o canal ainda estiver na lista ativa (Minha grade, modo kids, idioma).

/** Backspace fora de campos (quem chama filtra o alvo) ou a tecla "último canal" do controle (KEYCODE_LAST_CHANNEL → MediaLast). */
export function ehTeclaAnterior(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  return e.key === 'Backspace' || e.key === 'MediaLast';
}

export class CanalAnterior {
  #atual = null; #anterior = null;
  registrar(id) {
    if (id === this.#atual) return;
    this.#anterior = this.#atual; this.#atual = id;
  }
  /** O canal para onde voltar, dentro de `canais` (lista ativa), ou null. */
  anterior(canais) {
    if (!this.#anterior) return null;
    return canais.find((x) => x.id === this.#anterior) ?? null;
  }
}
