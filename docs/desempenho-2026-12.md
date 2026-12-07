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
| 3 | Alto | — (infra) | **Cache:** arquivos com hash (`js/app-*.js`, `css/*-<hash>.css`) e fontes saem sem `Cache-Control` (lifetime 0; Lighthouse estima 125–188 KB por visita) | **Grupo 1 (aprovado):** trecho pronto em `deploy/caddy/cache.caddy` — `immutable` por 1 ano só nos nomes com hash, `no-cache` em HTML, `sw.js`, `data/*.json`, i18n e config. O coordenador aplica no Caddy |
| 4 | Médio | — (infra) | **`/es` faz 2 redirecionamentos** (~1 s em 4G): `/es` → 308 `/es/` (`file_server` do Caddy, pasta sem barra) → meta refresh de `/es/index.html` (prévia do WhatsApp) para `/?lang=es` | **Grupo 1:** os dois saltos são do servidor; o repositório não tem link para `/es` (app, manifest, sw e canonical já usam `/?lang=es`). `redir /es /?lang=es 302` em `deploy/caddy/cache.caddy` leva direto, sem baixar a prévia. `/es/` continua com 200 para o robô do WhatsApp ler as metas |
| 5 | Médio | Baixo | 14 CSS bloqueantes na home (13 na medição) (recursos em arquivos separados) | **Corrigido (grupo 1):** o build junta as folhas de cada página, na ordem do HTML, num só `css/folhas-<hash>.css` (home 14→1, legais e saúde 2→1) |
| 6 | Baixo | — | SEO 90 no ES: link "Más información" sem texto descritivo, no aviso de consentimento de anúncios | **Corrigido (PR de SEO):** "Más información sobre privacidad" / "Saiba mais sobre privacidade" — ver `docs/seo.md` |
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

## Grupo 1 (CSS único, cache, /es)

Build de produção de main (antes) e deste PR (depois), servidos localmente, mesma grade.
Lighthouse celular (4G lenta, CPU 4×), **mediana de 7** na home PT:

| `/` PT | Perf | FCP | LCP | Speed Index | TBT | CLS | CSS locais | Bloqueio de renderização |
|---|---|---|---|---|---|---|---|---|
| main | 87 | 1,81 s | 1,81 s | 1,90 s | 413 ms | 0,027 | 13 | ~990 ms |
| este PR | 88 | **1,36 s** | **1,36 s** | **1,69 s** | 463 ms | 0,027 | **1** | **~550 ms** |

FCP e LCP caem 0,45 s porque o navegador espera uma folha só, não 13. O TBT varia de 350 a 1 700 ms entre execuções (iframe do YouTube) e não mudou com o CSS. No ES o FCP também caiu de 1,81 para 1,36 s; o LCP local segue distorcido pela grade sem gzip.

O visual é o mesmo: capturas da home PT, ES, kids, kids ES, TV, tema claro, saúde e termos, celular e desktop, dist antigo × novo, idênticas byte a byte. As poucas que variam têm 1 px na borda direita (barra de rolagem) e mudam entre execuções.

**Cache e /es (dependem do Caddy, `deploy/caddy/cache.caddy`):** testado num Caddy local sobre o `dist/`. `/es` → 302 `/?lang=es`. HTML, `sw.js`, grade e i18n → `no-cache`. `js/app-*.js`, `js/c/*.js`, `css/folhas-*.css` e `tema-inicial-*.js` → `public, max-age=31536000, immutable`. Fontes e imagens ficam como estão. Os números publicados devem ser medidos de novo depois do reload do Caddy.
