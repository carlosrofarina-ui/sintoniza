# Auditoria de UX — dezembro/2026

Rodada em 06/12/2026 no site publicado (https://sintoniza.38.49.216.109.sslip.io, main 3965761) e local.

Cenários:
- **Celular:** 360, 390 e 430 px em retrato, e deitado (844×390).
- **Desktop:** 1280 e 1920.
- **TV:** 1280×720 com `?tv=1`.
- **Temas:** claro e escuro.
- **Idiomas e modos:** PT e ES, normal e kids.

Medição automática por página (script de auditoria em Playwright): alvos < 44 px, textos cortados (`scrollWidth > clientWidth`), altura da barra e rolagem horizontal.

Legenda de prioridade:
- **P1:** atrapalha o uso em toda visita no celular.
- **P2:** visível e feio, mas não bloqueia.
- **P3:** detalhe.

## Achados (priorizados)

| # | P | Onde | Problema | Status |
|---|---|---|---|---|
| 1 | P1 | Celular, todos os modos | **Barra de controles apertada:** o título/criador fica espremido entre 7–8 botões e vira "C…", "M… T…" (kids 360 px) | **Corrigido:** 2 linhas, título/criador numa linha própria e ações distribuídas por igual (≥ 44 px a partir de 390 px) |
| 2 | P1 | Celular, kids | **"Guia de programação" quebra em 2 linhas** e "Canais (4)" também quebra ao lado | **Corrigido:** título e contagem sem quebra, fonte fluida no celular |
| 3 | P1 | Celular | **Nomes de canal cortados no guia:** "Pequenos C", "Dev & Códig", "Desenhos &", "Ciência & Ur" | **Corrigido:** até 2 linhas (line-clamp), com o nome inteiro na maioria dos canais |
| 4 | P2 | Celular, kids | "Ao vivo" da faixa da TV quebra em "Ao / vivo" ao lado do número | **Corrigido:** `nowrap` |
| 5 | P2 | Celular | Faixa da TV: o título no centro vira "VOCÊ…" (sobra pouco espaço entre CH−/CH+ e o botão cinema) | **Mitigado:** o título inteiro agora está logo abaixo (#1). Trocar o texto da pílula pelo nome do canal é mudança de JS/conteúdo, fica para outro PR |
| 6 | P2 | Desktop 1280 | Coluna da direita (info) tem um vão vazio grande entre "A seguir" e as ações rápidas | Aberto: rever o grid do palco (mover ações para logo após "A seguir") |
| 7 | P2 | Todos | Régua do guia começa cortada ("00" de 13:00) | **Corrigido (PR seguinte):** a borda esquerda cai numa marca de 30 min (`js/epg.js`, fora da TV) |
| 8 | P2 | Celular | Guia: filtros, navegação ±30 min e abas de dia ocupam 3–4 linhas antes da grade | **Corrigido (PR seguinte):** categorias numa linha e ±30 min/Agora/dias em outra, com rolagem horizontal e snap |
| 9 | P3 | Desktop | Filtros/abas do guia com 40 px de altura (abaixo de 44 px) | Aberto (desktop com mouse: aceitável; no celular e na TV já são 44/48 px) |
| 10 | P3 | Kids | Checkbox "Conforto sensorial" com 21 px | **Falso positivo:** o alvo é o `<label class="chave">`, com 44 px |
| 11 | P3 | Todos | "Pular para o conteúdo" e a marca com 43/42 px de altura | Aceitável: o link de pular só aparece no foco |
| 12 | P3 | Deitado | Sem rolagem horizontal nem layout shift visível; barra a 48 px | OK |
| 13 | — | Contraste/foco | axe AA 0 nos cenários testados (claro/escuro), foco visível em todos os controles | OK |

## Antes/depois

Capturas locais, fora do repositório:
- Antes: /tmp/claude-0/s/360935324241/scratchpad/ux/antes-pub/ (site publicado).
- Depois: /tmp/claude-0/s/360935324241/scratchpad/ux/depois/.

Comparações lado a lado:
- /tmp/claude-0/s/360935324241/scratchpad/ux/cmp-390-dark-canaldev.png
- /tmp/claude-0/s/360935324241/scratchpad/ux/cmp-360-dark-modokids.png

## O que mudou

Tudo em `css/recursos/ux-ajustes.css`, carregado por último em `index.html`. É só apresentação; nenhuma função ou texto muda.
