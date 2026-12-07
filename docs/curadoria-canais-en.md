# Curadoria de canais — grade em inglês (roadmap v3)

Mesmos critérios das grades PT e ES (`docs/curadoria-canais.md`, `docs/curadoria-canais-es.md`): só canais **oficiais**
(marca, selo, instituição ou criador com conteúdo próprio), **embeddable**, **ativos**, sem notícias nem política, e
passando pela moderação compartilhada (`data/moderacao.json`; kids: `madeForKids`, ≤ 60 min). Países que precisam
conseguir assistir (`regionRestriction`): **US, GB, CA** (`scripts/montar_grade.py`, `PAISES_EN`).
Ids com sufixo `-en`, mesmas faixas de numeração por categoria (100–199 kids, 300 ciência, 400 música…).

Verificação com a YouTube Data API v3: `channels.forHandle` (1 unidade), `playlists.list`, amostra de
`playlistItems` + `videos` (embeddable, `madeForKids`, duração) — sem `search`. Grade montada com
`scripts/montar_grade.py --fontes data/fontes-en.json --saida data/grade-en.json` e status com
`scripts/monitorar.py --grade data/grade-en.json --status data/status-en.json --fontes data/fontes-en.json`.

| Nome | Channel ID | URL | Categoria | Nº | Idioma | 24/7 | Embed (amostra) | Por que é oficial |
|---|---|---|---|---|---|---|---|---|
| Lofi Girl | UCSJ4gkVC6NrvII8umztf0Ow | https://www.youtube.com/@LofiGirl | música | 400 Lo-fi 24h (`lofi-en`) | instrumental | **sim** — live "lofi hip hop radio" (`rFZHOHl-L8A`); acervo de mixes como reserva | live embeddable=true | selo que produz a própria música; já é fonte do 400 PT e do 400 ES |

## Fases
- **Fase 1 (2026-12-07, PR 1/2):** estrutura `/en` + i18n + 400 Lo-fi 24h. Cota: montagem (5) + monitor (4) = **~9 unidades**.
