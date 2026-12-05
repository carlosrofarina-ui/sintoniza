# Conformidade com as Políticas de Desenvolvedor da API do YouTube — player limpo

As políticas proíbem sobreposições, molduras ou qualquer elemento visual **na frente de qualquer parte
do player incorporado**. Este documento lista o que ficava sobre o iframe e onde cada item foi parar.

## Inventário (antes → depois)

| Elemento | Onde estava (main 7cab47c) | Agora |
|---|---|---|
| Selo "Ao vivo" (`.selo-vivo`) | `position:absolute` no canto superior esquerdo da `.moldura`, sobre o vídeo | Na `.faixa-tv`, faixa própria **abaixo** do vídeo |
| "X pessoas vendo agora" (`.zap-aud-selo`) | Dentro do selo, sobre o vídeo | Junto ao selo, na `.faixa-tv` |
| OSD do zapping (`#zap-osd`, inclusive "sem sinal" do zapping) | `position:absolute; bottom` sobre o vídeo, `z-index:3` | Ocupa a `.faixa-tv` (absoluto *dentro da faixa*), nunca sobre o vídeo |
| Estática da troca de canal (`.moldura::after`, `z-index:2`) | Pseudo-elemento cobrindo o iframe carregado | `.tela-video::after` só aparece com o player **oculto** (`visibility:hidden` no `#player`) durante a troca — é um placeholder, não uma camada sobre o vídeo |
| Aviso de erro do player (`.aviso-player`) | Topo do vídeo, `z-index:4` | Na `.faixa-tv` |
| "Sem sinal" do canal (`.sem-sinal-osd`) | `inset:0; z-index:5` sobre o iframe | **Substitui** o iframe: `.tela-video.sem-sinal-on #player { display:none }` e o painel ocupa o lugar |
| Painel do modo foco (`.rec-foco`) | `position:absolute` à direita, cobrindo parte do vídeo (desktop) | Área própria do grid, **abaixo** do vídeo (desktop em duas colunas; celular em uma) |
| Modo ambiente: relógio, "a seguir", botão Sair (`.rec-amb`) | `inset:0; z-index:3` com gradiente sobre o vídeo | Faixa inferior própria do gabinete em tela cheia; o vídeo ocupa o espaço acima |
| Tela cheia (botão ⛶) | `.moldura` inteira | Mesmo layout: vídeo em cima, faixa embaixo |

Elementos que **não** ficam sobre o player e não mudaram: barra de controles, info, dial, guia, toasts
(`.rec-toasts` é fixo no canto, fora do gabinete em uso normal).

## Estrutura

```
.moldura (gabinete, grid: "tela" "faixa" ["foco"] "amb")
├─ .tela-video   → só o #player (iframe do YouTube) e, quando aplicável, o painel "sem sinal" que o substitui
├─ .faixa-tv     → selo Ao vivo + audiência; OSD do zapping e aviso de erro aparecem aqui
├─ .rec-foco     → modo foco (área própria)
└─ .rec-amb      → modo ambiente (faixa inferior própria)
```

## Outros pontos

- Nada oculta os controles nativos do player; `modestbranding` foi removido dos `playerVars` (parâmetro
  obsoleto, não deve ser usado como "hack" de marca).
- `prefers-reduced-motion`, modo kids e conforto sensorial continuam sem estática (`movimento.js`).

## Trava infantil (modo kids) — por que não há camada sobre o player

A "trava infantil" (`js/recursos/trava-kids.js`) impede que a criança saia do vídeo, **sem** colocar
nenhuma camada sobre o iframe — nem transparente — e sem esconder ou bloquear os controles do player.
As políticas da API do YouTube proíbem sobrepor o player ou impedir o uso dos controles nativos; uma
camada "invisível" sobre o vídeo seria exatamente isso. Por isso:

- Ao travar, tudo o que está **em volta** do player (cabeçalho, barra, CH±, guia, prancha, links,
  rodapé) recebe `inert` e fica esmaecido; a rolagem da página é desligada. A `.tela-video` (só o
  iframe) e o cadeado continuam ativos. Atalhos de teclado da página são bloqueados.
- Os controles do YouTube continuam utilizáveis. Se o vídeo for pausado com a trava ativa
  (`onStateChange` = `PAUSED`), o app chama `playVideo()` após ~1 s. Se o vídeo termina ou sai do ar,
  a programação segue normalmente.
- Destravar exige gesto de adulto: segurar o cadeado por 3 s (anel de progresso; funciona com toque,
  mouse e Espaço/Enter) ou responder à conta do portão parental (o mesmo do "Sair do modo kids"; não há
  PIN novo nem alteração do existente).
- Para bloquear o toque **no próprio vídeo**, a tela de ativação ensina a usar o recurso do sistema:
  "Fixar app" (Android) ou "Acesso Guiado" (iPhone/iPad) — fora do nosso código e do player.

## Teste automatizado

`scripts/player-limpo.mjs` (usado por `scripts/verificar-ui.mjs` em **todos** os casos): amostra uma
grade de pontos no retângulo do iframe e usa `document.elementsFromPoint` com `pointer-events` forçado;
qualquer elemento (ou pseudo-elemento de ancestral) acima do iframe falha a verificação. Casos extras:
`zapping-osd`, `troca-canal` (durante e depois da estática), `modo-foco`, `modo-foco-celular`,
`modo-ambiente`, `trava-kids`, `trava-kids-celular`, `trava-kids-dialogo-celular`, além de normal, kids, celular, erro e sem sinal.
