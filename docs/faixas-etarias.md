# Faixas etárias dos canais kids (item 40)

Cada canal kids (`kids: true`, faixa 100–199) tem `idades: [mín, máx]` em `data/fontes.json` / `data/fontes-es.json`
(copiado para a grade por `scripts/montar_grade.py`). O perfil da criança tem uma faixa (0–3, 4–6, 7–9, 10–12) e vê o
canal quando **as faixas se sobrepõem** (`js/perfis.js`, `canalPermitido`). Canal kids **sem** `idades` = `[4, 12]` (4+).

Se nenhum canal servir para a faixa (ex.: uma grade sem canal para 10–12), o perfil vê os canais feitos para
crianças **menores** (idade mínima ≤ topo da faixa): conteúdo de criança menor é sempre seguro; o contrário nunca acontece.

Critério: a idade-alvo declarada pela marca/produtora (pré-escola, canções de berçário, educativo de 6+), a duração e o
ritmo dos vídeos e o vocabulário. Na dúvida, a faixa mais conservadora (mínimo mais alto).

| Grade | Canal | Id | Idades | Fontes e motivo |
|---|---|---|---|---|
| PT | 100 Turminha | `kids` | 2–9 | Turma da Mônica, Mundo Bita, Palavra Cantada, ZiS, Peppa Pig, Bia&Nino, O Show da Luna!, Gugu DadaTV, Pocoyo: mistura de pré-escola (2+) com histórias e ciência para os primeiros anos do fundamental (até ~9). |
| PT | 101 Pequenos Curiosos | `curiosos` | 6–12 | Gato Galactico, Toobys, Bento e Totó, O Diário de Mika: humor, desafios e curiosidades de youtubers infantis, com ritmo e vocabulário de 6+. |
| PT | 102 Cantigas | `cantigas` | 0–5 | Galinha Pintadinha, Bob Zoom, Patati Patatá, LUCCAS TOON, 3Palavrinhas, Super Simple: canções de berçário e pré-escola. |
| PT | 103 Desenhos & Canções | `desenhos` | 0–7 | CoComelon, Little Baby Bum, Blippi, Discovery Kids, Bluey: de canções para bebês a desenhos de pré-escola. |
| ES | 100 Canciones Infantiles | `infantil-es` | 0–5 | CoComelon en Español, Little Baby Bum en Español, El Reino Infantil: canções de berçário e pré-escola. |
| ES | 101 Aventuras Kids | `aventuras-es` | 2–8 | Blippi en Español, El Payaso Plim Plim: exploração e valores para pré-escola e primeiros anos. |
| EN | 100 Nursery Rhymes | `kids-en` | 2–6 | Super Simple Songs, Cocomelon, Little Baby Bum: canções de berçário e pré-escola em inglês. |
| ES | 102 Mundo Curioso | `curiosos-es` | 7–12 | Paka Paka (canal público infantil da Argentina) e CNTV Infantil (Conselho Nacional de TV do Chile): ciência, história, povos originários, esportes e emoções, em séries educativas para o ensino fundamental. |

Cobertura por faixa:

| Faixa | PT | ES |
|---|---|---|
| 0–3 | Turminha, Cantigas, Desenhos & Canções | Canciones Infantiles, Aventuras Kids |
| 4–6 | os 4 canais | Canciones Infantiles, Aventuras Kids |
| 7–9 | Turminha, Pequenos Curiosos, Desenhos & Canções | Aventuras Kids, Mundo Curioso |
| 10–12 | Pequenos Curiosos | Mundo Curioso |

Canal ES para 7–12: **102 Mundo Curioso** (curadoria ES, fase 3).
