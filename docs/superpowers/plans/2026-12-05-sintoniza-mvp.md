# Plano — Sintoniza MVP

1. Núcleo de agenda (TDD): `js/agenda.js` + `tests/agenda.test.mjs` (pontoAtual, programacao, bordas: duração 0, época futura).
2. Script Python (TDD): `scripts/montar_grade.py` + `scripts/test_montar_grade.py` (ISO8601, filtro embeddable, mock HTTP). Gerar `data/fontes.json` e `data/grade.json` inicial.
3. Módulos puros (TDD): `i18n.js`, `cache.js`, `config.js`, `favoritos.js`, `kids.js` (frases CAA, regra "sem anúncio no kids").
4. UI: `index.html`, `css/app.css`, `app.js`, `player.js`, `epg.js`, `anuncios.js`; skill frontend-design.
5. PWA: `manifest.webmanifest`, `sw.js`, ícones SVG.
6. CSP + docs (`docs/anuncios-csp.md`, README com como rodar).
7. Verificação: testes, servidor local, screenshots (desktop, celular, kids, escuro) via Playwright, axe-core, console sem erros CSP.
Commits pequenos por etapa.
