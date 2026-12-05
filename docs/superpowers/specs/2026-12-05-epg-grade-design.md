# EPG em grade de horários — design

- **Lógica pura** em `js/grade-tempo.js` (testada em `tests/grade-tempo.test.mjs`): marcas de 30 min, posição/largura proporcional à duração (recortada no dia), estado atual/futuro/passado, progresso, abas de dia via `Intl`, faixa de linhas visíveis, bloco que contém um instante.
- **Renderização** em `js/epg.js` (`GuiaGrade`): um único contêiner com rolagem nos dois eixos; régua e coluna de canais `sticky`. Só renderiza blocos em [visível − 1 h, visível + 1 h] e as linhas visíveis (+ folga); rerenderiza ao cruzar meia hora de rolagem. Instantes alinhados à época (inteiros) servem de chave estável para foco.
- **Agulha "Agora"**: 1 elemento, movido por `transform` a cada 30 s; barras de progresso por `--p` + `scaleX`. Rerender completo só quando um programa no ar termina.
- **A11y**: `role="grid"` com `row`/`rowheader`/`gridcell`, tabindex itinerante; setas, Home/End, Enter/Espaço (atual sintoniza; outro mostra detalhes), F favorita. Nome acessível contém o texto visível. `aria-live` discreto para "agora passando" e detalhes.
- **Layout**: `.tela` é `display: contents`; a página usa `grid-template-areas`. Celular: player, barra compacta, guia; info e dial ocultos. Desktop ≥ 1000 px: guia ocupa a largura toda.
- **CSP**: posições via CSSOM (`style.setProperty`), nada de atributo `style`.
