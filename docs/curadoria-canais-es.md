# Curaduría de canales — grade en español (América Latina)

Item 37, fase 1. Prioridad del dueño: **Colombia, Argentina y México**. Mismos criterios del item 36
(`docs/curadoria-canais.md`): solo canales **oficiales** (marca, sello, institución o creador verificado por el
tamaño y el historial), **embeddable**, **activos** y que pasan por la moderación compartida (`data/moderacao.json`,
filtro kids: `madeForKids`, ≤ 60 min).

Verificación (2026-12-06, YouTube Data API v3): `channels.forHandle` (1 unidad) o `search type=channel` (100),
muestra de los últimos 25 uploads (`playlistItems` + `videos`): embeddable, `madeForKids`, fecha del último upload.
Grade armada con `scripts/montar_grade.py --fontes data/fontes-es.json --saida data/grade-es.json` (todos los canales
con ≥ 24 h) y `scripts/monitorar.py` (live del 400 al aire). Cuota usada en la curaduría + armado: ~480 unidades.

**22 fuentes, 10 canales** (21 fuentes nuevas + Lofi Girl, ya aprobado en la grade PT).

| Nombre | Channel ID | URL | Categoría | Número | Idioma / país | 24/7 | Embeddable (muestra) | Por qué es oficial |
|---|---|---|---|---|---|---|---|---|
| CoComelon en Español | UCu60hbJGH8nlCSFwfVe_wwA | https://www.youtube.com/@cocomelonenespanol-cancion-t6f | kids | 100 Canciones Infantiles | es | acervo | 25/25, MFK 25/25 | versión oficial en español de Moonbug (3,7 M, 1,5 mil videos) |
| Little Baby Bum en Español | UCHicabXz9rUMWLcdMqBtbxQ | https://www.youtube.com/@LittleBabyBumEspanol | kids | 100 | es | acervo | 25/25, MFK 25/25 | canal oficial de Moonbug en español (12,5 M) |
| El Reino Infantil | UCK1i2UviaXLUNrZlAFpw_jA | https://www.youtube.com/@elreinoinfantil | kids | 100 | es · AR | acervo | 25/25, MFK 25/25 | sello argentino Leader Music (71,7 M, 2,2 mil videos) |
| Blippi en Español | UC4YImPQT-_0kCh5joATwyhw | https://www.youtube.com/@BlippiEspanol | kids | 101 Aventuras Kids | es | acervo | 25/25, MFK 25/25 | canal oficial de Blippi en español (19,7 M) |
| El Payaso Plim Plim | UCYQo8CdhXD22qfwUBUw591Q | https://www.youtube.com/@elcanaldeplimplim | kids | 101 | es · AR | acervo | 25/25, MFK 25/25 | canal oficial de Plim Plim (Argentina, 35,8 M) |
| Platzi | UC55-mxUj5Nj3niXFReG44OQ | https://www.youtube.com/@Platzi | tech | 200 Código y Tecnología | es · CO | acervo | 25/25 | plataforma educativa colombiana (1,95 M) |
| EDteam | UCP15FVAA2UL-QOcGhy7-ezA | https://www.youtube.com/@EDteam | tech | 200 | es · PE/LatAm | acervo | 25/25 | escuela online de programación (1 M) |
| HolaMundo | UC4FHiPgS1KXkUMx3dxBUtPg | https://www.youtube.com/@HolaMundoDev | tech | 200 | es · LatAm | acervo | 25/25 | canal del creador (988 mil), tutoriales de programación |
| CuriosaMente | UCX16cLWl6dCjlZMgUBxgGkA | https://www.youtube.com/@CuriosaMente | ciencia | 300 Ciencia Curiosa | es · MX | acervo | 15/25 (montaje descarta los no embeddables) | divulgación científica mexicana (4,7 M) |
| Canal Encuentro | UC1zLDoKL-eKmd_K7qkUZ-ow | https://www.youtube.com/@Encuentro | ciencia | 300 | es · AR | acervo | 25/25 | canal educativo público argentino (961 mil, 6,9 mil videos) |
| DW Documental | UCQ1GpKa15ulyoQuxz7H4rng | https://www.youtube.com/@DWDocumental | ciencia | 301 Documentales | es | acervo | 25/25 | Deutsche Welle, documentales en español (6,2 M) |
| National Geographic Latinoamérica | UCnmlG_YzRYzWzJbW2oDn_ow | https://www.youtube.com/@natgeola | ciencia | 301 | es · LatAm | acervo | 25/25 | canal regional oficial de Nat Geo (1,5 M) |
| Lofi Girl _(reuso)_ | UCSJ4gkVC6NrvII8umztf0Ow | https://www.youtube.com/@LofiGirl | música | 400 Lo-fi 24h | instrumental | **sí** (radio en vivo) | ya aprobado (400 PT) | sello oficial; live 24/7 desde 2020 |
| Discos Fuentes Edimusica | UCujftLy4DoKZH-E7jttVMAQ | https://www.youtube.com/@DiscosFuentesEdimusica | música | 401 Cumbia y Salsa | es · CO | acervo (10 mil) | 25/25 | sello colombiano histórico de cumbia y salsa (3,2 M) |
| Paulina Cocina | UCpNbMDNc_GXApuxL4aHjSsA | https://www.youtube.com/@PaulinaCocina | culinaria | 500 Cocina Latina | es · AR | acervo | 25/25 | canal de la autora (4,75 M) |
| kiwilimón | UC2_z4Qr89l510_kajfPE-iA | https://www.youtube.com/@kiwilimon | culinaria | 500 | es · MX | acervo | 25/25 | portal mexicano de recetas (2,4 M) |
| Tastemade Español | UCFVQMp9mG0pklc9yxFCgB1w | https://www.youtube.com/@TastemadeES | culinaria | 500 | es · MX | acervo | 25/25 | versión oficial en español de Tastemade |
| Colombia Travel | UCkrC0S42JiVf3EDFdfW27sg | https://www.youtube.com/@colombiatravel | viagem | 600 Viajes | es · CO | acervo | 25/25 | ProColombia, promoción turística oficial |
| Alan por el Mundo | UCTJTpwrK4a-ajXs4-Wry09A | https://www.youtube.com/@AlanxelMundo | viagem | 600 | es · MX | acervo | 25/25 | canal del creador mexicano (3,9 M) |
| River Plate | UCXq6nwzvf5x4QKxA3CjHXbg | https://www.youtube.com/@RiverPlate | esportes | 700 Fútbol | es · AR | acervo | 25/25 | canal oficial del club (661 mil) |
| Atlético Nacional | UCkrIK625SYrWicaYiLJSXNw | https://www.youtube.com/@nacionaloficial | esportes | 700 | es · CO | acervo | 25/25 | canal oficial del club (Atlético Nacional TV) |
| Liga BBVA MX | UCq8BPLXtFeiSFOvmJrknWGg | https://www.youtube.com/@ligabbvamx | esportes | 700 | es · MX | acervo | 25/25 | canal oficial de la liga mexicana (1,45 M, 24 mil videos) |

## Descartados
- **Jauja Cocina Mexicana** (9,5 M): 0/25 embeddable.
- **Pocoyó Español** (@pocoyo): canal de España y solo 10/25 embeddable.
- **Boca Juniors**: no se encontró el canal oficial por handle (el `@bocajrs` es de un particular); queda para la fase 2.
- **Discovery Kids Latinoamérica**, **Plim Plim** `@PlimPlimOficial`, `@CoComelonenEspanol`: handles sin videos o de terceros;
  se usan los canales oficiales encontrados por búsqueda.
- Lives 24/7 "latinas" anónimas: sin dueño identificable (mismo criterio del item 36).

## Observaciones
- 400 usa la live de Lofi Girl (instrumental); un sello latino con live 24/7 oficial queda para la fase 2.
- Fútbol: solo canales de clubes/ligas con videos embeddables; partidos completos con derechos no entran.
- Kids ES: los mismos filtros (`kids: true`, rango 100–199, `madeForKids`, ≤ 60 min).
