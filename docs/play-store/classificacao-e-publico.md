# Classificação de conteúdo (IARC) e público-alvo

## Questionário IARC — respostas sugeridas

Categoria do app: **Entretenimento** (Play) · Tipo no questionário: **"Todos os outros tipos de app"**
(não é jogo, não é rede social, não é navegador).

| Pergunta (resumo) | Resposta | Por quê |
|---|---|---|
| Violência, sangue, conteúdo sexual, nudez, linguagem ofensiva, drogas, apostas **produzidos pelo app** | Não | o app não produz conteúdo |
| O app exibe conteúdo de terceiros / vídeos de outros que pode conter os itens acima? | **Sim, conteúdo curado** | os vídeos vêm de canais públicos do YouTube escolhidos por nós; documentários e notícias podem ter cenas de violência leve/realista e linguagem moderada |
| Os usuários podem interagir ou trocar conteúdo entre si (chat, UGC) | Não | não há chat, comentários nem envio de conteúdo |
| Compartilha a localização do usuário com outros | Não | |
| Permite compras digitais | Não | |
| Contém apostas/jogos de azar simulados | Não | |
| É um navegador ou mecanismo de busca irrestrito da web | Não | a busca é só dentro da nossa grade |

Resultado esperado: **Classificação indicativa (ClassInd) 12 ou 14**, PEGI 12, ESRB Teen — por causa dos canais
marcados 14+ (`eh14` em `js/classificacao.js`, selo "14" no player). Se o IARC der menos, mantenha (o
questionário é do conteúdo, não um teto). Se der mais que 14, revise quais canais puxaram a nota.

## Público-alvo e Famílias — avaliação e recomendação

O app tem um **modo infantil** com canais de desenho e música para crianças, perfis por idade e tempo de tela.
Isso importa para a seção "Público-alvo e conteúdo":

**Opção A — Público geral (13+), sem crianças no público-alvo**
- Mais simples: sem a política de Famílias.
- **Risco:** a ficha e o app têm um modo infantil claramente feito para crianças. O Console pergunta se o app
  "pode atrair crianças sem querer", e a revisão compara com a ficha. Declarar só 13+ com um modo infantil
  em destaque é **inconsistente** e pode levar a rejeição ou remoção.

**Opção B — Público misto (inclui menores de 13), sem entrar no programa "Professor aprovou"** ← **recomendada**
- É o que o app de fato é: público geral **e** um modo para crianças usarem com os pais.
- Consequências (política de Famílias):
  - Política de privacidade cobrindo crianças (COPPA/LGPD art. 14); a nossa já não coleta dados pessoais e o
    modo kids não envia nada além da contagem anônima; **recomendado**: não enviar audiência no modo kids
    (mudança pequena no código, fora deste PR).
  - **Anúncios**: para quem pode ser criança, só SDKs **autocertificados para Famílias**, sem anúncio
    personalizado. Hoje o app não tem anúncios (AdMob fora do APK) → nada a fazer agora. Se o AdMob for ligado:
    marcar as solicitações como **direcionadas a crianças** (`tagForChildDirectedTreatment`) / conteúdo G, só
    no modo geral e **nunca no modo kids** (já é regra do app), e mediação só com redes certificadas.
  - Conteúdo da ficha e do app adequado a crianças nas partes voltadas a elas (já é: modo kids só com canais
    infantis e sem anúncios).
  - Sem SDKs não aprovados para Famílias (hoje: só Capacitor e plugins próprios/oficiais, sem analytics de
    terceiros).
- **Faixas a marcar:** "6–8", "9–12", "13–15", "16–17", "18+". Não marcar "até 5" (o app não é feito para
  bebês/pré-escola, e essa faixa exige experiência só para essa idade).

**Opção C — Só crianças / "Professor aprovou"** — não recomendada: o app é majoritariamente de público geral,
e o programa exige revisão adicional e ausência de conteúdo adulto em todo o app.

**Recomendação:** **Opção B**. Antes de enviar: (1) confirmar que o modo kids não manda audiência (ou aceitar a
contagem anônima, já declarada); (2) ler a política atual de Famílias no Console (ela muda; o programa de
autocertificação de SDKs estava fechado para novos cadastros na última consulta), em
https://support.google.com/googleplay/android-developer/answer/9893335.
