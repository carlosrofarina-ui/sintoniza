# Spike: "mandar o canal para a TV" (Chromecast / Google Cast)

Só a avaliação; nada foi implementado. Pergunta: o Sintoniza consegue levar o canal que está passando para a
TV, respeitando os Termos e as políticas da API do YouTube (player oficial, sem esconder nem cobrir o vídeo,
sem baixar o vídeo, anúncios do YouTube intactos)?

## O que o Sintoniza toca hoje

Cada canal é uma sequência de vídeos públicos do YouTube tocados no **YouTube IFrame Player**, com início
calculado pelo relógio (`js/agenda.js`). O "canal" não é um stream único: é uma playlist com horário. Qualquer
saída para a TV precisa ou (1) rodar essa mesma lógica perto da TV, ou (2) entregar cada vídeo ao YouTube.

## Opções

### (a) Receiver customizado do Cast com o YouTube IFrame Player

Um *Web Receiver* (página HTML registrada no Google Cast SDK Developer Console) carrega o IFrame Player e a
mesma agenda; o celular vira controle remoto (sender) e manda só "sintonize o canal N".

- **Prós:** a experiência é a do Sintoniza (troca de canal, horário certo, guia); o celular pode desligar a tela.
- **Contras técnicos:**
  - Os Chromecasts rodam o receiver num Chrome embarcado limitado. O IFrame Player costuma funcionar, mas
    **não há suporte oficial** do YouTube para tocar o IFrame dentro de receivers de terceiros, e há relatos
    de erro 150/152 (vídeo bloqueado fora de "players incorporados") e de qualidade presa em 720p.
  - O **Sender no app Capacitor** precisa de plugin nativo (Cast SDK para Android, `play-services-cast-framework`).
    Não há plugin Capacitor oficial; os comunitários são pouco mantidos. No WebView, o Cast "do navegador"
    (`chrome.cast` / Presentation API) **não existe**: só funciona no Chrome desktop/Android, não no WebView.
    Ou seja: no app seriam ~300–500 linhas de Java (MediaRouteButton, SessionManager, canal de mensagens).
  - No site (Chrome), o sender JS funciona, mas Safari/Firefox não têm Cast.
- **Custo:** registro no Cast Developer Console **US$ 5** (uma vez), hospedagem do receiver em HTTPS (já temos),
  e o receiver só roda em aparelhos de teste registrados até publicar.
- **Risco de política:** **alto/incerto.** A política dos Serviços de API do YouTube exige o player oficial e
  proíbe "separar" áudio/vídeo ou tocar em contexto que o YouTube não suporte; o próprio YouTube tem a sua
  integração Cast. Um receiver de terceiros tocando IFrame pode ser visto como contorno, e a Google pode
  recusar a publicação do receiver. Também perde-se a identificação do usuário no YouTube na TV.

### (b) Mandar o vídeo para o app do YouTube na TV (cast nativo do YouTube)

O app/site abre o **vídeo atual** no YouTube (link `https://youtu.be/<id>?t=<segundos>`), e o usuário usa o
botão "Transmitir" do próprio YouTube.

- **Prós:** 100 % dentro das regras (é o fluxo do YouTube); custo zero; implementação mínima (um botão
  "Assistir na TV pelo YouTube" fora do player, que abre o link; no Android abre o app do YouTube).
- **Contras:** perde-se o "canal": a TV toca **só aquele vídeo** e depois segue as recomendações do YouTube,
  não a nossa programação. Não há API pública para empurrar uma fila para o YouTube na TV (o protocolo de
  "Lounge"/DIAL do YouTube é privado; usá-lo violaria os Termos).
- **Risco de política:** baixo (é só um link).

### (c) Orientar a usar o Sintoniza na Android TV / Google TV

O APK já roda na Android TV (`LEANBACK_LAUNCHER`, banner, D-pad: `js/recursos/app-tv.js`), com a mesma
programação, guia e troca de canal. Um Chromecast **com Google TV** é uma Android TV: instala o mesmo app.

- **Prós:** experiência completa do Sintoniza na TV, já pronta e testada; o IFrame Player roda no WebView
  como no celular; nenhuma regra nova do YouTube; custo zero.
- **Contras:** não funciona nos Chromecasts antigos (sem Google TV) nem em TVs só com Cast; depende de o
  usuário instalar o app na TV (por enquanto fora da Play Store: sideload do APK ou loja quando publicar).

## Comparação

| | (a) receiver próprio | (b) link para o YouTube | (c) app na Android/Google TV |
|---|---|---|---|
| Mantém o "canal" (programação) | sim | não (só o vídeo atual) | sim |
| Funciona no app (WebView Capacitor) | só com plugin nativo novo | sim (abre o app do YouTube) | — (o app é a TV) |
| Custo | US$ 5 + manutenção do receiver e do sender | zero | zero |
| Esforço | alto (receiver + sender nativo + testes em aparelho) | baixo | baixo (documentar; publicar na loja depois) |
| Risco de política do YouTube | **alto/incerto** | baixo | baixo |
| Chromecast antigo (sem Google TV) | sim | sim | não |

## Recomendação

**(c) agora, com (b) como complemento opcional; não fazer (a).**

1. **(c):** escrever um "Assistir na TV" na ajuda/site: em Android TV ou Chromecast com Google TV, instale o
   Sintoniza Play (já suportado) e use o controle remoto. É o único caminho que mantém o canal inteiro sem risco.
2. **(b), se o dono quiser algo para Chromecast antigo:** um botão discreto "Abrir este vídeo no YouTube"
   **fora** do player (nunca sobre o iframe), deixando claro que a TV vai tocar só o vídeo atual.
3. **(a)** só faria sentido com confirmação escrita do YouTube de que um Web Receiver com o IFrame Player é
   permitido; sem isso, o custo é alto e o risco de remoção do receiver ou da chave de API também.
