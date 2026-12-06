// Minha grade: o usuário escolhe e ordena os canais; com "Só minha grade" ligado, CH±, números, guia e D-pad
// passam só por eles. Salvo no localStorage (o mesmo do app), uma grade por idioma (PT e ES têm canais diferentes).
import { lerJson, gravarJson } from './recursos/armazenamento.js';

export const chaveMinhaGrade = (idioma) => `sintoniza:minha-grade:${idioma}`;

export class MinhaGrade {
  constructor(storage, idioma) {
    this.st = storage; this.chave = chaveMinhaGrade(idioma);
    const v = lerJson(storage, this.chave, null);
    this.ids = Array.isArray(v?.ids) ? [...new Set(v.ids.filter((x) => typeof x === 'string'))] : [];
    this.ligado = v?.ligado === true;
  }
  tem(id) { return this.ids.includes(id); }
  gravar() { gravarJson(this.st, this.chave, { ids: this.ids, ligado: this.ligado }); }
  adicionar(id) { if (!this.tem(id)) { this.ids.push(id); this.gravar(); } }
  remover(id) { this.ids = this.ids.filter((x) => x !== id); this.gravar(); }
  moverPara(id, pos) {
    const i = this.ids.indexOf(id); if (i < 0) return;
    const j = Math.max(0, Math.min(this.ids.length - 1, pos)); if (i === j) return;
    this.ids.splice(i, 1); this.ids.splice(j, 0, id); this.gravar();
  }
  mover(id, delta) { const i = this.ids.indexOf(id); if (i >= 0) this.moverPara(id, i + delta); }
  usarFavoritos(favs) { for (const id of favs) if (!this.tem(id)) this.ids.push(id); this.gravar(); }
  ligar(on) { this.ligado = !!on; this.gravar(); }
}

/** Canais que a TV percorre: com a grade ligada, só os escolhidos (na ordem dela) que existem em `canais`.
 *  `canais` já vem filtrado (kids só tem canais kids), então a grade nunca traz canal de fora. Vazia → todos. */
export function canaisDaGrade(canais, grade) {
  if (!grade?.ligado) return canais;
  const porId = new Map(canais.map((c) => [c.id, c]));
  const r = grade.ids.map((id) => porId.get(id)).filter(Boolean);
  return r.length ? r : canais;
}
