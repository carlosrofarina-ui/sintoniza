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
| Super Simple Songs | UCLsooMJoIpl_7ux2jvdPB-Q | https://www.youtube.com/@SuperSimpleSongs | kids | 100 Nursery Rhymes (`kids-en`, 2–6) | en · CA | acervo (909) | 25/25, MFK 25/25 | canal oficial da Super Simple (47,4 mi); já é fonte do 102 PT na versão em português |
| Cocomelon - Nursery Rhymes | UCbCmjCuTUZos6Inko4u57UQ | https://www.youtube.com/@CoComelon | kids | 100 | en · US | acervo (2,2 mil) | 25/25, MFK 25/25 | canal oficial da Moonbug (203 mi) |
| Little Baby Bum | UCKAqou7V9FAWXpZd9xtOg3Q | https://www.youtube.com/@LittleBabyBum | kids | 100 | en · US | acervo (3,6 mil) | 25/25, MFK 25/25 | canal oficial da Moonbug (41,6 mi) |
| Kurzgesagt, Veritasium, SmarterEveryDay, TED-Ed | UCsXVk37bltHxD1rDPwtNM8Q, UCHnyfMqiRRG1u-2MsSQLbXA, UC6107grRI4m0o2-emgoDnAA, UCsooa4yRKGN_zEE8iknghZA | — | ciência | 300 Science Explained (`science-en`) | en | acervo | vetados no 301 PT | criadores de divulgação científica com conteúdo próprio, já na grade PT |
| Free Documentary Nature | UCQtW2oz8ec8pHjjxawujNjg | https://www.youtube.com/@FreeDocumentaryNature | ciência | 301 Wildlife Documentaries (`documentaries-en`) | en | acervo | vetado no 301 PT | distribuidora oficial de documentários de natureza; `duracaoMaxMin: 120` |
| Nature Relaxation Films · playlist "Signature Films with Nature Sounds" | UC4lp9Emg1ci8eo2eDkB-Tag (PLdhB2hC90YEtzqvf0Tg1yX9WqsRQpUzd4) | https://www.youtube.com/@NatureRelaxationFilms | natureza | 960 Nature & Relax (`nature-en`) | sem fala | acervo | vetado no 960 PT | filmes próprios; `duracaoMaxMin: 180` |
| Lofi Girl | UCSJ4gkVC6NrvII8umztf0Ow | https://www.youtube.com/@LofiGirl | música | 400 Lo-fi 24h (`lofi-en`) | instrumental | **sim** — live "lofi hip hop radio" (`rFZHOHl-L8A`); acervo de mixes como reserva | live embeddable=true | selo que produz a própria música; já é fonte do 400 PT e do 400 ES |

## Fases
- **Fase 1 (2026-12-07, PR 1/2):** estrutura `/en` + i18n + 400 Lo-fi 24h. Cota: montagem (5) + monitor (4) = **~9 unidades**.
- **Fase 2 (2026-12-07, PR 2/2):** + 100 Nursery Rhymes (2–6, `madeForKids`), 300 Science Explained, 301 Wildlife
  Documentaries, 960 Nature & Relax. Fontes reaproveitadas da grade PT quando possível (sem nova verificação de canal).
  Descartados: **Free Documentary - History** (só história de guerra/nazismo em destaque na amostra), **DW Documentary**
  (mistura documentários políticos e de atualidades). Cota: verificação dos 3 canais kids (9) + montagens (36) +
  monitor (9) = **~54 unidades**. Total das duas PRs: **~63 unidades**.
