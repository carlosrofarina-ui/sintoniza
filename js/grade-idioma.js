// Grade por idioma (item 37): cada idioma tem sua própria grade e status. config.grades mapeia idioma → URL;
// config.grade continua sendo o padrão (configs antigas, idioma sem grade própria).
export const CHAVE_IDIOMA = 'sintoniza:idioma';

export function gradeDoIdioma(config, idioma) {
  return config?.grades?.[idioma] ?? config?.grade ?? 'data/grade.json';
}

export const statusDoIdioma = (idioma) => (idioma === 'es' ? 'data/status-es.json' : 'data/status.json');

/** Chave do cache local da grade: PT mantém a antiga; os demais idiomas têm a sua (offline nunca mistura grades). */
export const chaveCacheGrade = (idioma) => (idioma === 'pt-BR' ? 'sintoniza:grade' : `sintoniza:grade:${idioma}`);
