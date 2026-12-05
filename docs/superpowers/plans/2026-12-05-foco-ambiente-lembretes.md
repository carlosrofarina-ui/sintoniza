# Plano — Modo foco, modo ambiente e lembretes

Objetivo: três recursos isolados em `js/recursos/` + `css/recursos/` + `i18n/recursos/`, montados por um único ponto em `js/app.js` (`// recurso:foco-lembretes`), nunca no modo kids.

Decisões (padrões, sem bloqueio de produto):
- Pomodoro 25/5 configurável (1–90 / 1–30 min); aviso discreto = toast + bipe curto WebAudio (desligável); título da aba mostra `▶ 24:59 Foco`.
- Atalhos: `Alt+Shift+F` foco, `Alt+Shift+A` ambiente (fora de campos de texto e da grade). `Esc` fecha ambos.
- Ambiente: `.moldura` em tela cheia (Fullscreen API) + camada com relógio e "a seguir"; UI some após 3 s sem mouse; Esc sai; movimento só reexibe a UI.
- Lembretes: botão "Lembrar-me" no detalhe de bloco FUTURO do EPG; aviso 5 min antes; permissão de Notification pedida só no clique; sem permissão → toast. `setTimeout` reagendado em `visibilitychange`/`focus`; só funciona com a aba aberta (sem push/servidor nesta fase).
- i18n em arquivos próprios (`i18n/recursos/<idioma>.json`), para não colidir com a reestilização.

Tarefas (TDD na lógica pura):
1. `foco-logica.js`: relógio do Pomodoro (iniciar/pausar/retomar/estado/avançar fase), formatação do título, preferências e tarefas com storage tolerante a erro.
2. `lembretes-logica.js`: adicionar/remover/listar, momento do aviso, limpeza de vencidos, atraso do próximo setTimeout.
3. UI: `foco.js`, `ambiente.js`, `lembretes.js`, `index.js` (montagem) + CSS com tokens existentes.
4. Ponto de montagem em `app.js` + `canalId/inicio` no detalhe do EPG.
5. Verificação: `npm test`, `npm run test:py`, axe/CSP via `scripts/verificar-ui.mjs` + casos novos.
