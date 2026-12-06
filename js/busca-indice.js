// Busca de canais e programas: normalização, índice (construído uma vez por carga da grade) e ranking.
// Puro (sem DOM); testado em tests/busca.test.mjs.
import { programacao, emLive } from './agenda.js';

/** Sem acentos (NFD), minúsculas, só letras/números separados por um espaço. */
export function normalizar(s) {
  return String(s ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * canais: da grade (já filtrados, ex.: kids); [de, ate): janela de programas; categoria(id) → nome no idioma.
 * Programas: uma entrada por canal+vídeo, na ocorrência no ar ou na próxima (repetições do ciclo somem).
 */
export function construirIndice({ canais, epocaMs, de, ate, categoria = (c) => c }) {
  const idxCanais = canais.map((c) => ({
    id: c.id, numero: c.numero, nome: c.nome, categoria: categoria(c.categoria) ?? c.categoria, live: emLive(c),
    nNome: normalizar(c.nome), nCat: normalizar(categoria(c.categoria) ?? c.categoria), nNum: String(c.numero),
  }));
  const programas = [];
  for (const c of canais) {
    const vistos = new Set();
    let blocos = [];
    try { blocos = programacao(c, epocaMs, de, ate); } catch { /* canal sem episódios */ }
    for (const b of blocos) {
      if (b.fim <= de) continue;
      const chave = b.episodio.videoId ?? b.episodio.titulo;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      programas.push({
        canalId: c.id, numero: c.numero, canal: c.nome, titulo: b.episodio.titulo ?? '', criador: b.episodio.canal ?? '',
        inicio: b.inicio, fim: b.fim, live: !!b.live,
        nTitulo: normalizar(b.episodio.titulo), nCriador: normalizar(b.episodio.canal),
      });
    }
  }
  return { canais: idxCanais, programas, criadoEm: Date.now() };
}

// Pontuação de um termo num campo normalizado: palavra inteira > início de palavra > trecho.
function nota(campo, termo) {
  if (!campo) return 0;
  if (campo === termo) return 100;
  const palavras = campo.split(' ');
  if (palavras.includes(termo)) return 60;
  if (campo.startsWith(termo)) return 55;
  if (palavras.some((p) => p.startsWith(termo))) return 40;
  return campo.includes(termo) ? 15 : 0;
}
// Todos os termos têm de casar em algum campo (E); soma das melhores notas, com peso por campo.
function notaTermos(termos, campos) {
  let total = 0;
  for (const t of termos) {
    let melhor = 0;
    for (const [campo, peso] of campos) melhor = Math.max(melhor, nota(campo, t) * peso);
    if (!melhor) return 0;
    total += melhor;
  }
  return total;
}

export function estadoPrograma(p, agora) {
  if (p.live) return 'aovivo';
  return p.inicio <= agora && agora < p.fim ? 'agora' : 'depois';
}

export function buscar(indice, consulta, agora, { maxCanais = 8, maxProgramas = 12 } = {}) {
  const q = normalizar(consulta);
  if (!q) return { canais: [], programas: [] };
  const termos = q.split(' ');
  const canais = [];
  for (const c of indice.canais) {
    // número exato do canal é o atalho mais forte (digitar "402")
    const n = termos.length === 1 && c.nNum === q ? 1000 : notaTermos(termos, [[c.nNome, 1], [c.nCat, 0.7], [c.nNum, 0.9]]);
    if (n) canais.push({ ...c, nota: n });
  }
  canais.sort((a, b) => b.nota - a.nota || a.numero - b.numero);
  const programas = [];
  for (const p of indice.programas) {
    if (p.fim <= agora) continue; // já acabou (índice construído há um tempo)
    const n = notaTermos(termos, [[p.nTitulo, 1], [p.nCriador, 0.6]]);
    if (!n) continue;
    const estado = estadoPrograma(p, agora);
    programas.push({ ...p, estado, nota: n + (estado === 'depois' ? 0 : 25) });
  }
  // relevância; empate: o que está no ar / começa antes
  programas.sort((a, b) => b.nota - a.nota || a.inicio - b.inicio);
  return { canais: canais.slice(0, maxCanais), programas: programas.slice(0, maxProgramas) };
}
