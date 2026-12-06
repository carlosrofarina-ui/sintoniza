# Curaduría de canales — grade en español (América Latina)

Item 37, fase 1. Prioridad del dueño: **Colombia, Argentina y México**. Mismos criterios del item 36
(`docs/curadoria-canais.md`): solo canales **oficiales** (marca, sello, institución o creador verificado por el
tamaño y el historial), **embeddable**, **activos** y que pasan por la moderación compartida (`data/moderacao.json`,
filtro kids: `madeForKids`, ≤ 60 min).

Verificación (2026-12-06, YouTube Data API v3): `channels.forHandle` (1 unidad) o `search type=channel` (100),
muestra de los últimos 25 uploads (`playlistItems` + `videos`): embeddable, `madeForKids`, fecha del último upload.
Grade armada con `scripts/montar_grade.py --fontes data/fontes-es.json --saida data/grade-es.json` (todos los canales
con ≥ 24 h) y `scripts/monitorar.py` (live del 400 al aire). Cuota usada en la curaduría + armado: ~480 unidades.

**34 fuentes, 14 canales** (fase 1: 22 fuentes / 10 canales; fase 2: + Fania Records en el 402 nuevo y + El Canal de Boca en el 700; fase 3: + Paka Paka y CNTV Infantil en el 102 nuevo, 7–12 años; fase 4: + Codiscos en el 403 nuevo; fase 5: + 7 playlists de Canal 22 y TV UNAM en el 302 nuevo).

| Nombre | Channel ID | URL | Categoría | Número | Idioma / país | 24/7 | Embeddable (muestra) | Por qué es oficial |
|---|---|---|---|---|---|---|---|---|
| CoComelon en Español | UCu60hbJGH8nlCSFwfVe_wwA | https://www.youtube.com/@cocomelonenespanol-cancion-t6f | kids | 100 Canciones Infantiles | es | acervo | 25/25, MFK 25/25 | versión oficial en español de Moonbug (3,7 M, 1,5 mil videos) |
| Little Baby Bum en Español | UCHicabXz9rUMWLcdMqBtbxQ | https://www.youtube.com/@LittleBabyBumEspanol | kids | 100 | es | acervo | 25/25, MFK 25/25 | canal oficial de Moonbug en español (12,5 M) |
| El Reino Infantil | UCK1i2UviaXLUNrZlAFpw_jA | https://www.youtube.com/@elreinoinfantil | kids | 100 | es · AR | acervo | 25/25, MFK 25/25 | sello argentino Leader Music (71,7 M, 2,2 mil videos) |
| Blippi en Español | UC4YImPQT-_0kCh5joATwyhw | https://www.youtube.com/@BlippiEspanol | kids | 101 Aventuras Kids | es | acervo | 25/25, MFK 25/25 | canal oficial de Blippi en español (19,7 M) |
| El Payaso Plim Plim | UCYQo8CdhXD22qfwUBUw591Q | https://www.youtube.com/@elcanaldeplimplim | kids | 101 | es · AR | acervo | 25/25, MFK 25/25 | canal oficial de Plim Plim (Argentina, 35,8 M) |
| Paka Paka _(fase 3)_ | UCVVNYxncuD4EfHpKDlPIYcQ | https://www.youtube.com/@canalpakapaka | kids | 102 Mundo Curioso (7–12) | es · AR | acervo (4,6 mil) | 25/25, MFK 25/25 | canal público infantil de Argentina (929 mil); series educativas propias (Zamba, Plumín, ciencia, emociones) |
| CNTV Infantil _(fase 3)_ | UCau4-kG-esaX6dc3X1g44vg | https://www.youtube.com/@cntvinfantil | kids | 102 | es · CL | acervo (1,7 mil) | 25/25, MFK 25/25 | Consejo Nacional de Televisión de Chile (939 mil): series propias y financiadas por el fondo CNTV (pueblos originarios, personajes, deportes) |
| Platzi | UC55-mxUj5Nj3niXFReG44OQ | https://www.youtube.com/@Platzi | tech | 200 Código y Tecnología | es · CO | acervo | 25/25 | plataforma educativa colombiana (1,95 M) |
| EDteam | UCP15FVAA2UL-QOcGhy7-ezA | https://www.youtube.com/@EDteam | tech | 200 | es · PE/LatAm | acervo | 25/25 | escuela online de programación (1 M) |
| HolaMundo | UC4FHiPgS1KXkUMx3dxBUtPg | https://www.youtube.com/@HolaMundoDev | tech | 200 | es · LatAm | acervo | 25/25 | canal del creador (988 mil), tutoriales de programación |
| CuriosaMente | UCX16cLWl6dCjlZMgUBxgGkA | https://www.youtube.com/@CuriosaMente | ciencia | 300 Ciencia Curiosa | es · MX | acervo | 15/25 (montaje descarta los no embeddables) | divulgación científica mexicana (4,7 M) |
| Canal Encuentro | UC1zLDoKL-eKmd_K7qkUZ-ow | https://www.youtube.com/@Encuentro | ciencia | 300 | es · AR | acervo | 25/25 | canal educativo público argentino (961 mil, 6,9 mil videos) |
| DW Documental | UCQ1GpKa15ulyoQuxz7H4rng | https://www.youtube.com/@DWDocumental | ciencia | 301 Documentales | es | acervo | 25/25 | Deutsche Welle, documentales en español (6,2 M) |
| National Geographic Latinoamérica | UCnmlG_YzRYzWzJbW2oDn_ow | https://www.youtube.com/@natgeola | ciencia | 301 | es · LatAm | acervo | 25/25 | canal regional oficial de Nat Geo (1,5 M) |
| Canal 22 · Tratos y retratos 1994 / 1995, Ancestras _(fase 5, playlists)_ | UCwFaHK7ir817prgY5Y-qemw | https://www.youtube.com/@canal22 | ciencia | 302 México Documental | es · MX | acervo (playlists) | 37/37, 7/7, 8/8 | televisora cultural pública de México (Secretaría de Cultura); entrevistas con escritores y artistas, serie documental sobre mujeres de la historia prehispánica |
| TV UNAM · Nuestro Golfo de México, A la conquista del sabor, Tesoros y secretos del Barrio Universitario, Pensar los Museos _(fase 5, playlists)_ | UCrnbT_nd9Dvg87PXefx7pQA | https://www.youtube.com/@tvunam | ciencia | 302 | es · MX | acervo (playlists) | 13/13, 7/8, 8/8, 7/7 | canal de la Universidad Nacional Autónoma de México; producción propia de naturaleza, gastronomía, patrimonio y museos |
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
| El Canal de Boca _(fase 2)_ | UCPlRurmY1Vn_lfwn-vKX6BQ | https://www.youtube.com/@elcanaldeboca | esportes | 700 | es · AR | acervo (3,3 mil) | 50/50; 6/50 con `regionRestriction` (el montaje descarta los bloqueados en CO/AR/MX) | canal oficial del Club Atlético Boca Juniors (desde 2008, 547 mil): lo dice la descripción, coincide con el sitio del club y transmite reserva/femenino del propio club |
| Fania Records _(fase 2)_ | UC8ZpFsxodudZcJRBLq6aQTA | https://www.youtube.com/@faniarecords | música | 402 Salsa Fania 24h | es/en · salsa (NY/PR) | **sí**: "The Fania YouTube STATION" | 50/50, 0 bloqueados en CO/AR/MX | sello histórico de la salsa (desde 2009, 1,48 M); la live son lyric videos de su propio catálogo, no reuploads |
| Codiscos _(fase 4)_ | UCMt4GuchIJh48XJFB3iyXQQ | https://www.youtube.com/@Codiscos | música | 403 Música Colombiana | es · CO | acervo (7,7 mil) | 25/25 | sello discográfico de Medellín (desde 1950, 17,3 M): videos oficiales y con letra de su propio catálogo (vallenato, salsa, música popular, tropical) |

## Descartados
- **Jauja Cocina Mexicana** (9,5 M): 0/25 embeddable.
- **Pocoyó Español** (@pocoyo): canal de España y solo 10/25 embeddable.
- **Boca Juniors** (fase 1): no estaba en los handles probados; **resuelto en la fase 2** con `El Canal de Boca` (arriba).
- Lives 24/7 de noticias (fase 2): **NTN24** (`jwPDuxta-p0`) bloqueada en **CO** y US; **N+ FORO** (Televisa, al aire desde
  2025-02-28, embeddable) bloqueada en US y territorios: válida para CO/AR/MX, pero exige una categoría de noticias que la
  grade no tiene. **DW Español** y **FRANCE 24 Español** (embeddables, sin bloqueos) no son latinas. Quedan como opción.
- Lives de "radio latina 24/7" de la búsqueda (Fusión Latina, Latin Sounds, CumbiaTube, Cali Salsa Radio, etc.): mezclas de
  otros artistas sin dueño de los derechos, es decir, reuploads. Fania es la excepción: sello dueño del catálogo.
- **Discovery Kids Latinoamérica**, **Plim Plim** `@PlimPlimOficial`, `@CoComelonenEspanol`: handles sin videos o de terceros;
  se usan los canales oficiales encontrados por búsqueda.
- Lives 24/7 "latinas" anónimas: sin dueño identificable (mismo criterio del item 36).

## Observaciones
- **Fase 5 (2026-12-06), 302 México Documental:** `scripts/montar_grade.py` y `monitorar.py` aceptan fuentes con
  `playlistId` (además de `channelId`): leen solo esa playlist, no los uploads, y no gastan `channels.list`. Así entran
  Canal 22 y TV UNAM sin noticias ni política. Elegidas: series propias de cultura, naturaleza, gastronomía y museos.
  Descartadas: *Culturas Veintidós* (noticiero cultural, trae desfile militar y temas políticos), *Masiosare*,
  *Con el pueblo, por el pueblo…*, *Memorial del 68* (política), *Historias recuperadas* (películas de Filmoteca, derechos
  de terceros), cápsulas cortas (*Me gusta México*, *Original Baja California*). Verificación con `channels.forHandle` +
  `playlists.list` + `playlistItems` + `videos` (sin `search`) + `montar_grade.py --so-canais mexico-es`:
  **~48 unidades**. Resultado: 44 videos, 24,1 h.
- **Fase 4 (2026-12-06), canal de CO/MX:** 403 Música Colombiana con **Codiscos** (CO). Probados antes y descartados:
  **Canal 22** (MX) y **TV UNAM** (MX), cultura y documentales pero mezclan noticias y política en los uploads
  (Canal 22 retransmite la conferencia presidencial); **Señal Colombia** y **RTVCPlay** (CO), mismo problema
  (noticiero RTVC Ahora en los uploads); **Discos Peerless** (MX), solo 109 videos. En la fase 4 el montaje usaba la
  playlist de uploads entera; desde la fase 5 acepta `playlistId` (ver arriba). Bloqueados en
  `data/moderacao.json`: `KbfiLnjNAaA` (live de 7 h que dominaría el canal) y `YMFkhoc4lI0` (título grosero).
  Verificación con `channels.forHandle` + `playlistItems` + `videos` (sin `search`) + `montar_grade.py --so-canais
  colombiana-es` (3 veces): **~55 unidades**.
- 400 usa la live de Lofi Girl (instrumental). **Fase 2:** el sello latino con live 24/7 oficial es **Fania Records**
  (402 Salsa Fania 24h). La live `Gi5a798DMAE` está al aire sin cortes desde **2026-08-07**, es embeddable y está bloqueada
  solo en CH/PT/TR. Antes ya había transmisiones regulares del sello: Raíces (2025-10, 2026-02), Salsa Sundays, tributos a
  Lavoe, Ponceña y Maelo, y Fania All Stars. Si la estación sale del aire, `monitorar.py` marca `noAr: false` y el 402 pasa
  al acervo del sello (24 h).
- Fútbol, fase 2: el 700 suma El Canal de Boca. Sus transmisiones completas son del propio club (reserva, femenino,
  eventos), así que no hay derechos de terceros.
- Kids ES fase 2: ningún canal kids nuevo. **Fase 3 (2026-12-06):** 102 Mundo Curioso (7–12) con **Paka Paka** (AR) y
  **CNTV Infantil** (CL; prioridad CO/AR/MX: Paka Paka solo da 20,4 h y no encontramos canal infantil 7–12 oficial y activo en
  CO/MX: `@MiSenal` sin videos públicos, `@OnceNinos`/`@onceninosmx`/`@SenalColombiaKids` inexistentes). Títulos revisados
  contra miedo/violencia: se bloqueó `T39nmKz5L88` ("La casa embrujada") en `data/moderacao.json`; "Miedo" de Tiku es
  educación emocional y queda. Verificación por `channels.forHandle` + `playlistItems` + `videos` (sin `search`) y
  `montar_grade.py --so-canais curiosos-es`: **~80 unidades** de cuota.
- Fase 2 (2026-12-06): búsquedas, verificación y `montar_grade.py --so-canais salsa-es,futbol-es` + `monitorar.py`.
  Aproximadamente 1 060 unidades de cuota.
- Fútbol: solo canales de clubes/ligas con videos embeddables; partidos completos con derechos no entran.
- Kids ES: los mismos filtros (`kids: true`, rango 100–199, `madeForKids`, ≤ 60 min).
