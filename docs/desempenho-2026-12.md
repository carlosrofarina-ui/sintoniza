# Desempenho — dezembro/2026

Medição em 06/12/2026 do site publicado (https://sintoniza.38.49.216.109.sslip.io, main 5e48462).

**Como medi:**
- Lighthouse 13.7 em modo celular, 4G lenta simulada e CPU 4×; mediana de 3 execuções.
- Playwright com CPU 4× e rede de 1,6 Mbps / 150 ms, para isolar o CLS e as tarefas longas.

O iframe do YouTube responde pela maior parte dos bytes e por parte do TBT. Fica fora de escopo: é o player oficial e não pode ser alterado.

## Antes (publicado)

| Página | Perf | SEO | Boas práticas | A11y | FCP | LCP | TBT | CLS | Bytes | Pedidos |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` (PT) | 88 | 100 | 96 | 100 | 0,9 s | 0,9 s | 468 ms | 0* | 1,4 MB | 56 |
| `/es` | 74 | 90 | 96 | 100 | 1,4 s | 1,4 s | 495 ms | **0,353** | 7,1 MB** | 70 |

\* Na PT, o Lighthouse deu CLS 0 em 3 execuções. O Playwright mostra o mesmo salto de 0,353 do ES na PT:
depende de a grade chegar antes ou depois da primeira pintura.

\** Bytes de vídeo do próprio YouTube (o player começa a carregar a mídia), fora do nosso controle.

## Achados

| # | Ganho | Risco | Achado | Ação |
|---|---|---|---|---|
| 1 | **Alto** | Baixo | **CLS 0,353 no celular.** Depois da grade, o guia desce ~23 px: a linha do título da barra de controles cresce (74→90 px), a linha de categorias aparece vazia e depois ganha 56 px, a faixa da TV ganha CH−/CH+ (+7 px) e a busca + "Ocultar guia" acrescentam uma linha ao topo do guia | **Corrigido:** altura reservada para essas linhas no celular (`css/recursos/ux-ajustes.css`, item 7) |
| 2 | Médio | Baixo | **Recálculo de estilo forçado no guia.** `tique()` lia `--px-min` com `getComputedStyle` logo após trocar todas as linhas; era 374 ms na CPU 4× | **Corrigido:** o valor lido no `render()` é reaproveitado (`js/epg.js`). Maior tarefa longa: ~594 → ~499 ms. O TBT total quase não muda, porque o recálculo restante é inevitável na primeira pintura do guia |
| 3 | Alto | — (infra) | **Cache:** arquivos com hash (`js/app-*.js`, `css/*-<hash>.css`) e fontes saem sem `Cache-Control` (lifetime 0; Lighthouse estima 125–188 KB por visita) | **Recomendação para o dono (Caddy, fora deste PR):** `Cache-Control: public, max-age=31536000, immutable` para `/js/*`, `/css/*` e `/fonts/*` com hash; `no-cache` para `index.html`, `sw.js` e `data/*.json` |
| 4 | Médio | — (infra) | **`/es` faz 2 redirecionamentos** (~1 s em 4G): `/es` → 308 `/es/` (Caddy) → meta refresh para `/?lang=es` | Recomendação: divulgar o link direto `/?lang=es` (ou `/es/`). Um redirecionamento 302 de `/es` e `/es/` direto para `/?lang=es` no Caddy elimina os dois saltos |
| 5 | Baixo | Baixo | 14 CSS bloqueantes (recursos em arquivos separados) | Aberto: juntar o CSS no build (`scripts/build.mjs`, arquivo de outro worker) |
| 6 | Baixo | — | SEO 90 no ES: link "Más información" sem texto descritivo, no aviso de consentimento de anúncios | Aberto (área de anúncios, fora do escopo): trocar por "Más información sobre privacidad" |
| 7 | — | — | TBT restante: YouTube (`www-widgetapi.js` ~125 ms) e a montagem inicial do guia | Fora de escopo / aceitável |

## Depois (local, build de produção)

Build de produção (`npm run build`) de main e deste PR, servido localmente com a grade publicada copiada.
Lighthouse, mediana de 3:

| Página | Perf | TBT | CLS | LCP |
|---|---|---|---|---|
| `/` PT, main | 79 | 171 ms | 0,353 | 1,8 s |
| `/` PT, este PR | **95** | 199 ms | **0,027** | 1,8 s |

Playwright, CLS da carga no celular:

| Página | Publicado | Este PR (local) |
|---|---|---|
| `/?lang=es` | 0,353 | **0,027** |
| `/` | 0,143–0,353 | **0,027** |
| `?modo=kids` | — | **0,017** |

O 0,027 que sobra é o botão "Ocultar guia" chegando dentro da área já reservada.

Lighthouse local no ES fica distorcido: o servidor local não comprime a `grade-es.json` (376 KB, contra 66 KB com gzip em produção). Por isso, para o ES valem os números do Playwright.
