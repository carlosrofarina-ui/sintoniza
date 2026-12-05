# Pesquisa: tunegrid.app (referência funcional)

Data: 2026-12-05. Navegação anônima via camofox, sem login. Reproduzimos a IDEIA; nada de código/CSS/textos copiados.

## Funções observadas
- **Player ao vivo** (YouTube IFrame) com selo "ON AIR"/"Sincronizado": botão para ressincronizar com a transmissão.
- Mostra canal (número, ex. CH 201), programa, episódio, tempo `06:02 / 28:30`, "faltam 22 min", "A seguir" com faixa horária.
- Controles: mudo/volume, legendas, tela cheia, CH−/CH+, canal aleatório, favoritar, compartilhar link (`?canal=201`), "reportar problema" (mailto com ID do vídeo).
- **EPG**: filtros por categoria (13), por idioma do canal (PT/EN), favoritos, filtro "TEA/ASD", dia (hoje + 2), navegação ±30 min, "agora", ocultar guia. Grade horária por canal com blocos de programa (ex. 07:00–11:00).
- Link "pular para o guia" (skip link), alternância claro/escuro, idioma da interface PT/EN.
- **Modo kids** (`?modo=kids`): só canais infantis, *portão parental* (desbloqueio para sair), limite de tempo diário (+15 min pelos pais), modo conforto sensorial, canais marcados como TEA-friendly.
- **Prancha CAA** ("Comunicar"): 5 cartões com emoji + rótulo + frase falada (Água/"Quero beber água", Comida, Banheiro, Pausa, Ajuda) e botão Voz ligada/desligada.
- Modelo de dados (`/grade.json`): `categorias[]`, `programas{id:{nome,cor,episodios[{id,titulo,duracao}]}}`, `canais[]{numero,nome,categoria,idioma,fallbackProgramaId,...}`. Sincronização calculada no cliente.

## Canais do YouTube usados (categorias pedidas)
IDs de canal (UC…) não aparecem no grade.json deles: apenas IDs de vídeo. A coluna "Canal YouTube" traz o handle quando conhecido; `scripts/montar_grade.py` resolve o channelId pelo vídeo de exemplo (gravado em `data/fontes.json`) (API `videos.list` → `snippet.channelId`) quando houver `YOUTUBE_API_KEY`.

### Infantil
| Criador | Canal YouTube | Vídeo exemplo |
|---|---|---|
| Turma da Mônica | https://www.youtube.com/@turmadamonica | ky53h68zgCA |
| Mundo Bita | https://www.youtube.com/@mundobita | 96QRhdSpBWU |
| Palavra Cantada | https://www.youtube.com/@palavracantada | 1IVHsvPqEkA |
| ZiS | https://www.youtube.com/channel/UCOTrtO54roYEm9C8Tgxnjdg | uB6SiBInwK0 |
| Peppa Pig (PT) | https://www.youtube.com/channel/UCvD9GB-E4q_TuMpwUtFBhLA | UfuQeDSlhag |
| Gato Galactico | https://www.youtube.com/@gatogalactico | 2mADWTE2hLg |
| Bia&Nino | https://www.youtube.com/channel/UCerEuo5beXIb--qBaiDhSQA | qRjEa67vzV0 |
| O Show da Luna! | https://www.youtube.com/channel/UC-adUJnjdrRnRlOJGoDtTqw | D3LZ-ZeZeoo |
| Manual do Mundo | https://www.youtube.com/@manualdomundo | y53uJbnzvjs |
| Toobys Português | https://www.youtube.com/channel/UCjT9KdfbeG0hK01XkCTaNTw | BnJPBv14G_k |
| Gugu DadaTV | https://www.youtube.com/channel/UCtK643oS4BsoYJPoyxFLC_w | QRj2sYOmwnE |
| Bento e Totó | https://www.youtube.com/channel/UCeVpY5P9nvQavvVMaGadIyg | VpH7f6BumA0 |
| Pocoyo Brasil | https://www.youtube.com/channel/UCEnXFTwKRy4zSafAGPkooNA | D6CV3MFCSrA |
| O Diário de Mika | https://www.youtube.com/channel/UCjhEPI7VpQ6WN0xq9XXrn6g | tOqF3du7JBM |
| Super Simple Songs | https://www.youtube.com/@SuperSimpleSongs | GzrjwOQpAl0 |
| Storyline Online | (a resolver) | iN63vWT2ZRI |
| SciShow Kids | https://www.youtube.com/@scishowkids | 4VinwOQkHGg |
| Numberblocks | (a resolver) | -dKDf6im0C4 |
| Blippi | https://www.youtube.com/@Blippi | RH9qr5iXpIA |
| Steve and Maggie | (a resolver) | Trx71XFOG1o |
| Woohoo Storytime | (a resolver) | M3gEqYTcGSU |
| Ms Rachel | https://www.youtube.com/@msrachel | VvoO9-L1KA4 |
| English Singsing | (a resolver) | LrW_Ny5lipg |
| We Do Listen | (a resolver) | KoskXsFhazk |

### Dev & Tech
| Criador | Canal YouTube | Vídeo exemplo |
|---|---|---|
| Fabio Akita | https://www.youtube.com/@Akitando | HEaIsKm-pao |
| Código Fonte TV | https://www.youtube.com/@codigofontetv | vGuqKIRWosk |
| Renato Augusto | https://www.youtube.com/channel/UC9iusg9ZUmiSqXmppE9J1IQ | m_anIoKW7Jg |
| Curso em Vídeo / Gustavo Guanabara | https://www.youtube.com/@CursoemVideo | S9uPNppGsGo |
| Fernanda Kipper | https://www.youtube.com/channel/UCpKvMmsF6QrkVr_zWaLGK-A | YY_hf0FOIcU |
| Attekita Dev | https://www.youtube.com/channel/UCetRsdZxDQDcgVDJd6erz6g | coM7enZIFvI |
| Rafaella Ballerini | https://www.youtube.com/channel/UC_-uuuZbY0AAt9CViNzvc-Q | DqTITcMq68k |
| Filipe Deschamps | https://www.youtube.com/@FilipeDeschamps | r18Bvr3Dyfg |
| Diolinux | https://www.youtube.com/@Diolinux | QZ2nyxzZXPY |
| Lucas Montano | https://www.youtube.com/channel/UCyHOBY6IDZF9zOKJPou2Rgg | smSMfq2Pphc |
| Technology Connections | https://www.youtube.com/@TechnologyConnections | ms8uu0zeU88 |
| Branch Education | https://www.youtube.com/@BranchEducation | dX9CGRZwD-w |
| ByteByteGo | https://www.youtube.com/@ByteByteGo | BTjxUS_PylA |
| Web Dev Simplified | https://www.youtube.com/@WebDevSimplified | mUdAoSwJ8Uw |
| CS50 | https://www.youtube.com/@cs50 | 2WtPyqwTLKM |
| Computerphile | https://www.youtube.com/@Computerphile | ySN5Wnu88nE |
| 3Blue1Brown | https://www.youtube.com/@3blue1brown | aircAruvnKk |
| Ben Eater | https://www.youtube.com/@BenEater | kRlSFm519Bo |
| Stuff Made Here | https://www.youtube.com/@StuffMadeHere | 2OfjZ3ORJfc |

### Ciência / Natureza / Educação
| Criador | Canal YouTube | Vídeo exemplo |
|---|---|---|
| Ciência Todo Dia | https://www.youtube.com/@CienciaTodoDia | 8UqNVzY0EVg |
| SpaceToday | https://www.youtube.com/channel/UC_Fk7hHbl7vv_7K8tYqJd5A | B_hS-zAbklk |
| Mundo Sem Fim | https://www.youtube.com/channel/UCOJNw9aHGRkYuIOqwU7yK-Q | _tKxoqeP33s |
| DW Brasil | https://www.youtube.com/channel/UCkJ8uPxz6UvoI6ihgQJZnww | OYNchdlp8IY |
| Planeta Aves | https://www.youtube.com/channel/UCQwHYU3ZbSLG6LOVwtvuozg | hfTx75Do99E |
| Nerdologia | https://www.youtube.com/@nerdologia | e7w9JpuSL4k |
| Kurzgesagt | https://www.youtube.com/@kurzgesagt | Cyl3X88KEgg |
| Astrum | https://www.youtube.com/@astrumspace | pZh5BWCNmmE |
| DW Documentary | https://www.youtube.com/@DWDocumentary | FIuItUNbmOA |
| Free Documentary Nature | https://www.youtube.com/channel/UCQtW2oz8ec8pHjjxawujNjg | 5xdZNHf5T2k |
| Veritasium | https://www.youtube.com/@veritasium | DxL2HoqLbyA |
| SmarterEveryDay | https://www.youtube.com/@smartereveryday | Bh7Xf3Ox7K8 |
| CrashCourse | https://www.youtube.com/@crashcourse | Yocja_N5s1I |
| TED-Ed | https://www.youtube.com/@TEDEd | 9N8hsXQapjY |
| Numberphile | https://www.youtube.com/@numberphile | dDl7g_2x74Q |

### Lo-fi / Música
| Criador | Canal YouTube | Vídeo exemplo |
|---|---|---|
| Lofi Girl | https://www.youtube.com/@LofiGirl | lTRiuFIWV54 |
| Cafe Music BGM | https://www.youtube.com/channel/UCJhjE7wbdYAae1G25m0tHAA | neV3EPgvZ3g |
| Soothing Relaxation | https://www.youtube.com/@SoothingRelaxation | lCOF9LN_Zxs |
| Halidon Classical | https://www.youtube.com/channel/UCyOfqgtsQaM3S-VZnsYnHjQ | Rb0UmrCXxVA |
| Instrumental Sesc Brasil | https://www.youtube.com/channel/UCAvVsLvggnn7KnDRJ9Iv6mQ | Lxn4T-K8FMM |
| Sofar Sounds | https://www.youtube.com/@SofarSounds | KXwZMMvs4C4 |
| Scary Pockets | https://www.youtube.com/@scarypockets | ZmUENUZx2w0 |
| Postmodern Jukebox | https://www.youtube.com/@PostmodernJukebox | m3lF2qEA2cw |
| NPR Music (Tiny Desk) | https://www.youtube.com/@nprmusic | j82L3pLjb_0 |
| KEXP | https://www.youtube.com/@kexp | J5vFMnMvW78 |

Observação: handles conhecidos de memória pública; todos devem ser revalidados pelo script (`embeddable`, `channelId`).
