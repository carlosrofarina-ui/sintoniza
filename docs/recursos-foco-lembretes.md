# Modo foco, modo ambiente e lembretes

Módulos isolados: `js/recursos/*.js`, `css/recursos/foco-lembretes.css`, `i18n/recursos/{pt-BR,es}.json`.
Montados por um único ponto em `js/app.js` (comentários `// recurso:foco-lembretes`) e **nunca no modo kids**.

| Recurso | Como usar | Persistência |
|---|---|---|
| Modo foco | Botão “Modo foco” ou `Alt+Shift+F`. Pomodoro 25/5 (ajustável 1–90/1–30 min), relógio, até 7 tarefas. A aba mostra `▶ 24:59 · Foco`. Aviso por toast + bipe opcional. `Esc` fecha. | `sintoniza:foco:prefs`, `sintoniza:foco:tarefas` |
| Modo ambiente | Botão “Modo ambiente” ou `Alt+Shift+A`. Tela cheia com relógio e “a seguir”; a interface some após 3 s sem mouse; mover o mouse/teclar a mostra; `Esc` sai. | — |
| Lembretes | No guia, abra um programa futuro → “Lembrar-me”. Aviso 5 min antes. “Meus lembretes” lista e cancela. | `sintoniza:lembretes` |

## Limitação dos lembretes (fase atual)
Não há servidor nem Web Push: o aviso é um `setTimeout` na própria página.
- Só dispara com o Sintoniza aberto em alguma aba. Com a aba fechada, nada é avisado.
- Abas em segundo plano têm timers atrasados/congelados; o agendamento é refeito em `visibilitychange`/`focus` e avisos vencidos (até o início do programa + 5 min) aparecem ao voltar.
- A permissão de notificação só é pedida no clique em “Lembrar-me”. Sem permissão (ou sem a API), o aviso vira um toast dentro do site.

## Verificação
`npm test` cobre a lógica (Pomodoro, tarefas, prefs, lembretes, paridade de chaves i18n).
`BASE=http://localhost:8080/ SHOTS=shots node tests/ui-recursos.mjs` (playwright + axe-core) roda axe WCAG 2.1 AA, checa CSP e gera screenshots.
