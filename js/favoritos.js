const CHAVE = 'sintoniza:favoritos';

export class Favoritos {
  constructor(storage = globalThis.localStorage) {
    this.st = storage;
    try { this.ids = new Set(JSON.parse(storage.getItem(CHAVE)) ?? []); } catch { this.ids = new Set(); }
  }
  tem(id) { return this.ids.has(id); }
  lista() { return [...this.ids]; }
  alternar(id) {
    this.ids.has(id) ? this.ids.delete(id) : this.ids.add(id);
    try { this.st.setItem(CHAVE, JSON.stringify(this.lista())); } catch { /* ignora */ }
    return this.tem(id);
  }
}
