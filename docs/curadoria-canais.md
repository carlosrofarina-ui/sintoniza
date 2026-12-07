# Curadoria de canais — item 36 (mais canais 24/7)

Pesquisa em 2026-12-06 com a YouTube Data API v3: canal resolvido por handle/busca e conferido nos dados do
próprio canal (inscritos, nº de vídeos, `status.madeForKids`); amostra dos **25 últimos uploads** de cada canal
em `videos.list` (`status.embeddable`, `madeForKids`, data). A moderação existente (`data/moderacao.json`) vale
para todos; os infantis passam também pelo filtro kids (exige `madeForKids`, ≤ 60 min, coletâneas só das fontes
liberadas).

| Nome | ID do canal | URL | Categoria | Nº (canal Sintoniza) | Idioma | 24/7 | Embed (amostra) | Por que é oficial/confiável |
|---|---|---|---|---|---|---|---|---|
| CoComelon em Português | UC7G8k15G_FOFQ0hlyj_R7_w | https://www.youtube.com/@cocomelonbr | kids | 103 Desenhos & Canções | pt | acervo grande (1,4 mil vídeos) | 25/25, madeForKids 25/25 | canal oficial PT-BR da marca (Moonbug), 4,4 mi inscritos |
| Blippi em Português | UCiciNcI9sVSqn3YsGmG3PQQ | https://www.youtube.com/@BlippiPortugues | kids | 103 | pt | acervo grande (1 mil) | 25/25, MFK 25/25 | oficial PT da marca (Moonbug), educativo, 4,6 mi |
| Little Baby Bum em Português | UCbcL7DLAdd6beWdh2GAnqmA | https://www.youtube.com/@littlebabybumbrasil | kids | 103 | pt | acervo grande (1,9 mil) | 25/25, MFK 25/25 | oficial PT (Moonbug), 3,9 mi |
| Discovery Kids Brasil | UCb7mSDa6UVj6ZEbvpd8_iyg | https://www.youtube.com/@discoverykidsbr | kids | 103 | pt | acervo grande (4,6 mil) | 25/25, MFK 25/25 | canal oficial da emissora no Brasil, 5,4 mi |
| Bluey Português Brasil | UCxTmdyNdj-s9t79UjVdLT_g | https://www.youtube.com/@blueyportuguesbrasil-canal | kids | 103 | pt | acervo (739) | 25/25, MFK 25/25 | "Canal Oficial" da BBC Studios/Ludo para o Brasil, 4,3 mi |
| National Geographic Brasil | UCFupUY6CNLg5Z7U7u4oEb5w | https://www.youtube.com/@natgeobrasil | ciência (documentários) | 305 Documentários | pt | acervo (741) | 25/25 | canal oficial da Nat Geo no Brasil, 939 mil |
| Canal Futura | UC2mmP8ysfyko40KSn90x6Og | https://www.youtube.com/@canalfuturaorgbr | ciência (documentários) | 305 | pt | acervo enorme (13,6 mil) | 25/25 | canal oficial da TV educativa (Fundação Roberto Marinho), 1 mi |
| Discovery Brasil | UCt6iLNEJT6v9VHm9hQ04W6g | https://www.youtube.com/@discoverybr | ciência (documentários) | 305 | pt | acervo (6,6 mil) | 25/25 (as lives do canal ficam fora: a grade usa só vídeos não-live) | canal oficial da Discovery no Brasil, 4,8 mi |
| Free Documentary - History | UCsgPO6cNV0wBG-Og3bUZoFA | https://www.youtube.com/@FreeDocumentaryHistory | ciência (história) | 303 História do Mundo | en | acervo (432 docs longos) | 25/25 | canal oficial da distribuidora (mesma rede do Free Documentary Nature já na grade), 1,1 mi |
| Tastemade Brasil | UC-ddSPJhtaBX8Nf6DK2RFIg | https://www.youtube.com/@TastemadeBR | culinária | 501 Receitas do Dia | pt | acervo (3,4 mil) | 25/25 | canal oficial da Tastemade no Brasil, 1,4 mi |
| TudoGostoso | UCBuP6FLScLbgTEUWP0wmI3A | https://www.youtube.com/@tudogostoso | culinária | 501 | pt | acervo (3,1 mil) | 25/25 | canal oficial do maior site de receitas do Brasil, 1 mi |
| Mohamad Hindi | UC92stP3p40WmY-6-8X14zbQ | https://www.youtube.com/@mohindi | culinária | 501 | pt | acervo (1,7 mil) | 25/25 | canal do próprio chef (conteúdo autoral), 3,2 mi |
| Cafe Music BGM channel | UCJhjE7wbdYAae1G25m0tHAA | https://www.youtube.com/@cafemusicbgmchannel | música (live) | 404 Café Jazz 24h | instrumental | **sim** — "Relaxing Jazz Piano Radio" ao vivo desde 2019-01-15 (e "Rainy Jazz… Bossa Nova Radio", idem) | live embeddable=true | selo que produz a própria música; já era fonte do 400 (uploads); a live tem histórico de 7 anos |
| _(reuso)_ Chillhop Music e Lofi Girl | UCOxqgCwgOqC2lMqC5PYz_Dg, UCSJ4gkVC6NrvII8umztf0Ow | — | música | 405 | instrumental | uploads | já vetados (402/400) | selos oficiais já na grade; completam 24 h no 405 |
| NoCopyrightSounds | UC_aEa8K-EOJ3D6gOs7HcyNg | https://www.youtube.com/@NoCopyrightSounds | música (livre de direitos) | 405 Música Livre | instrumental/en | acervo (2,2 mil) | 25/25 | selo oficial de música livre para criadores, 34 mi |
| StreamBeats by Harris Heller | UCQ6hCusHlsIDXqoTbbTHSUQ | https://www.youtube.com/@streambeatsbyharrisheller | música (livre de direitos) | 405 | instrumental | acervo (mixes longos; último upload 2026-04) | 25/25 | canal oficial do projeto StreamBeats (música livre para streamers) |
| Biscoito Fino | UC0MFq331Z7_CoSFimP84Mbw | https://www.youtube.com/@biscoitofino | música (MPB) | 406 Brasilidades (MPB) | pt | acervo enorme (9,5 mil) | 25/25 | canal oficial da gravadora de MPB (Chico Buarque, Maria Bethânia…), 1,3 mi |
| Nature Relaxation Films · playlist "Signature Films with Nature Sounds" _(roadmap v3, grupo 3)_ | UC4lp9Emg1ci8eo2eDkB-Tag (playlist PLdhB2hC90YEtzqvf0Tg1yX9WqsRQpUzd4) | https://www.youtube.com/@NatureRelaxationFilms | natureza (nova) | 960 Natureza & Relaxar | sem fala (sons da natureza) | acervo (85 vídeos na playlist, ~149 h) | 25/25 nos uploads, 49/50 na playlist | filmes próprios do criador (David Huting, 1,07 mi, 677 vídeos, ativo); só a playlist de sons da natureza: sem música licenciada nem ASMR |

**15 fontes novas** (Cafe Music BGM já era fonte; aqui vira também o canal live 404).

## Natureza & Relaxar (960, categoria nova `natureza`)
- Categoria nova com rótulo pt-BR "Natureza & Relaxar" / es "Naturaleza y relax", cor própria (`--cat-natureza`,
  escuro `#7DD3FC`, claro `#0369A1`, AA sobre o fundo claro) e imagem OG. Entra no filtro do guia como as demais; no modo kids não aparece.
- Fonte por `playlistId` (PR #56): só a playlist de sons da natureza, não os uploads (que têm música e cenas de Natal).
- `duracaoMaxMin: 180` no canal (campo novo de montagem, não vai para a grade): a playlist tem maratonas de 7–12 h que
  ocupariam o dia todo. Bloqueados em `data/moderacao.json`: `le2vhI3klew` (lareira de Natal) e `auzMNn6xMAI` (cena de
  Natal com luzes), que não são natureza.
- Resultado: 20 vídeos, 25,6 h, todos ≤ 2,5 h. Cota: `channels.forHandle` + `playlists.list` + `playlistItems` +
  `videos` (sem `search`) e 4 montagens `--so-canais natureza`: **~21 unidades**.
- Descartados: Relaxing White Noise (ruído branco/ventilador, não imagens da natureza); playlists do mesmo criador com
  música ("Signature Films with Music", "Lounge & Upbeat").

## Esportes Radicais (850, categoria nova `radicais`)
- Categoria nova: pt-BR "Esportes Radicais", es "Deportes extremos"; cor escura `#FDE047`, clara `#A16207` (AA no fundo
  claro); sem ícone, como as demais; fora do modo kids.
- Fontes só por `playlistId`, de séries **produzidas pelas próprias marcas** (sem transmissão de liga/evento com direitos de TV):
  Red Bull (UCblfuW_4rakIf2h6aqANefA, 30,8 mi) com *Who is JOB*, *Miles Above*, *Climbing*, *Kayaking*, *Wakeboarding*,
  *Backyards*; GoPro (UCqhnX4jA0A5paNd1v-zEysw, 11,3 mi) com *Surf*, *Snow*, *Skate Road Trip New Zealand*, *The Fourth
  Phase* (Travis Rice). Embed: 33/34–50/50 por playlist na amostra.
- `duracaoMaxMin: 60`. Bloqueado `3ELckYo2PN0` (coletânea de quedas de *Who is JOB*).
- Descartadas: *Red Bull Signature Series* (highlights de eventos de terceiros, ex.: Burton US Open, Volcom Pipe Pro),
  *Rampage* e *Crashed Ice* (quedas em destaque), *Flugtag*, F1 e esportes de motor, *GoPro Awards* (vídeos de usuários).
- Resultado: 210 vídeos, 24,0 h. Cota: `channels.forHandle` + `playlists.list` + `playlistItems` + `videos` (sem `search`)
  e 2 montagens `--so-canais radicais`: **~75 unidades**.

## Aulas & Cursos (250, categoria nova `aulas`)
- Categoria nova: pt-BR "Aulas & Cursos", es "Clases y cursos"; cor escura `#F0ABFC`, clara `#A21CAF` (AA); sem ícone; fora do kids.
- Fontes por `playlistId`: **Khan Academy Brasil** (UCXj2oSzwg6G0iBjKg33joMQ, ONG, 657 mil, aulas próprias e gratuitas) com
  Matemática avançada, Física EM, Biologia EM, Química EM, Álgebra, Probabilidade, Ciências Ambientais e Ciências EM: Evolução;
  **UNIVESP** (UCBL2tfrwhEhX52Dze_aO3zA, universidade pública de SP, 1,45 mi) com Inglês (Ciclo Básico, com Libras).
  `duracaoMaxMin: 60`. Resultado: 198 vídeos, 24,0 h.
- Os uploads da Khan foram descartados: misturam tutoriais da plataforma (Khanmigo, "criando uma turma") e ações de
  secretarias de educação. As demais playlists de disciplina da UNIVESP têm vídeos **não listados** (o montador só aceita
  públicos). Professor Ferretto e similares: vendem cursos nos vídeos. Finanças pessoais e programação básica ficaram sem
  fonte pública própria de qualidade nesta rodada.
- Cota: `channels.forHandle` + `playlists.list` + `playlistItems` + `videos` (sem `search`) e 3 montagens: **~76 unidades**.

## Descartados

- **Vila Sésamo** (@vila_sesamo, oficial, embed 25/25): nenhum vídeo passou no filtro kids na montagem (acervo recente de
  vídeos longos); fica para quando houver episódios curtos.

- **Masha e o Urso** (@mashaurso, oficial Animaccord): quase todo o acervo recente são coletâneas de 1 h+; o filtro kids
  (≤ 60 min) não deixa nada, e liberar coletâneas lotaria o canal 103 com poucos vídeos longos. Fica para depois.

- **Smithsonian Channel** (oficial, mas sem upload desde 2024-06): não atende "ativo".
- **Lives "24/7 jazz/bossa" achadas na busca** (Velvet Cat Jazz, Aube Atelier, The Sunday Parlor, Duskwell, Lofi Brasil,
  Golden Bossa Nova…): canais anônimos/recentes, sem dono identificável do conteúdo (provável música gerada ou
  covers sem licença clara). Fora pelo critério "canal oficial do dono do conteúdo".
- **TV Cultura**: oficial, mas o acervo mistura jornalismo e política; fora do perfil de canal temático.
- NCS e StreamBeats **não** estavam ao vivo na checagem (`search eventType=live` vazio): entram por acervo, não como live.

## Como foi checado (reproduzível)

`channels.list` (`forHandle`/`id`), `search.list type=channel` só quando o handle era ambíguo (cota: 100/unidade),
`playlistItems.list` + `videos.list` em lote (1 unidade cada), `search.list eventType=live` só para as lives.
Total gasto ≈ 2 mil unidades (curadoria + montagem só dos canais alterados). A chave nunca é impressa nem versionada.
