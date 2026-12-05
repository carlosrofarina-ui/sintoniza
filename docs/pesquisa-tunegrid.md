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
IDs de canal (UC…) não aparecem no grade.json deles: apenas IDs de vídeo. A coluna "Canal YouTube" traz o handle quando conhecido; `scripts/montar_grade.py --resolver-canais` resolve o channelId pelo vídeo de exemplo (API `videos.list` → `snippet.channelId`) quando houver `YOUTUBE_API_KEY`.

### Infantil
| Criador | Canal YouTube | Vídeo exemplo |
|---|---|---|
| Turma da Mônica | https://www.youtube.com/@turmadamonica | ky53h68zgCA |
| Mundo Bita | https://www.youtube.com/@mundobita | 96QRhdSpBWU |
| Palavra Cantada | https://www.youtube.com/@palavracantada | 1IVHsvPqEkA |
| ZiS | (a resolver) | uB6SiBInwK0 |
| Peppa Pig (PT) | (a resolver) | UfuQeDSlhag |
| Gato Galactico | https://www.youtube.com/@gatogalactico | 2mADWTE2hLg |
| Bia&Nino | (a resolver) | qRjEa67vzV0 |
| O Show da Luna! | (a resolver) | D3LZ-ZeZeoo |
| Manual do Mundo | https://www.youtube.com/@manualdomundo | y53uJbnzvjs |
| Toobys Português | (a resolver) | BnJPBv14G_k |
| Gugu DadaTV | (a resolver) | QRj2sYOmwnE |
| Bento e Totó | (a resolver) | VpH7f6BumA0 |
| Pocoyo Brasil | (a resolver) | D6CV3MFCSrA |
| O Diário de Mika | (a resolver) | tOqF3du7JBM |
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
| Renato Augusto | (a resolver) | m_anIoKW7Jg |
| Curso em Vídeo / Gustavo Guanabara | https://www.youtube.com/@CursoemVideo | S9uPNppGsGo |
| Fernanda Kipper | (a resolver) | YY_hf0FOIcU |
| Attekita Dev | (a resolver) | coM7enZIFvI |
| Rafaella Ballerini | (a resolver) | DqTITcMq68k |
| Filipe Deschamps | https://www.youtube.com/@FilipeDeschamps | r18Bvr3Dyfg |
| Diolinux | https://www.youtube.com/@Diolinux | QZ2nyxzZXPY |
| Lucas Montano | (a resolver) | smSMfq2Pphc |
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
| SpaceToday | (a resolver) | B_hS-zAbklk |
| Mundo Sem Fim | (a resolver) | _tKxoqeP33s |
| DW Brasil | (a resolver) | OYNchdlp8IY |
| Planeta Aves | (a resolver) | hfTx75Do99E |
| Nerdologia | https://www.youtube.com/@nerdologia | e7w9JpuSL4k |
| Kurzgesagt | https://www.youtube.com/@kurzgesagt | Cyl3X88KEgg |
| Astrum | https://www.youtube.com/@astrumspace | pZh5BWCNmmE |
| DW Documentary | https://www.youtube.com/@DWDocumentary | FIuItUNbmOA |
| Free Documentary Nature | (a resolver) | 5xdZNHf5T2k |
| Veritasium | https://www.youtube.com/@veritasium | DxL2HoqLbyA |
| SmarterEveryDay | https://www.youtube.com/@smartereveryday | Bh7Xf3Ox7K8 |
| CrashCourse | https://www.youtube.com/@crashcourse | Yocja_N5s1I |
| TED-Ed | https://www.youtube.com/@TEDEd | 9N8hsXQapjY |
| Numberphile | https://www.youtube.com/@numberphile | dDl7g_2x74Q |

### Lo-fi / Música
| Criador | Canal YouTube | Vídeo exemplo |
|---|---|---|
| Lofi Girl | https://www.youtube.com/@LofiGirl | lTRiuFIWV54 |
| Cafe Music BGM | (a resolver) | neV3EPgvZ3g |
| Soothing Relaxation | https://www.youtube.com/@SoothingRelaxation | lCOF9LN_Zxs |
| Halidon Classical | (a resolver) | Rb0UmrCXxVA |
| Instrumental Sesc Brasil | (a resolver) | Lxn4T-K8FMM |
| Sofar Sounds | https://www.youtube.com/@SofarSounds | KXwZMMvs4C4 |
| Scary Pockets | https://www.youtube.com/@scarypockets | ZmUENUZx2w0 |
| Postmodern Jukebox | https://www.youtube.com/@PostmodernJukebox | m3lF2qEA2cw |
| NPR Music (Tiny Desk) | https://www.youtube.com/@nprmusic | j82L3pLjb_0 |
| KEXP | https://www.youtube.com/@kexp | J5vFMnMvW78 |

Observação: handles conhecidos de memória pública; todos devem ser revalidados pelo script (`embeddable`, `channelId`).
