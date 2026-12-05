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

## Teste automatizado

`scripts/player-limpo.mjs` (usado por `scripts/verificar-ui.mjs` em **todos** os casos): amostra uma
grade de pontos no retângulo do iframe e usa `document.elementsFromPoint` com `pointer-events` forçado;
qualquer elemento (ou pseudo-elemento de ancestral) acima do iframe falha a verificação. Casos extras:
`zapping-osd`, `troca-canal` (durante e depois da estática), `modo-foco`, `modo-foco-celular`,
`modo-ambiente`, além de normal, kids, celular, erro e sem sinal.
