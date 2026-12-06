# Player resiliente, erros e moderação

## No aparelho (js/resiliencia.js + js/app.js)
- Falha = erro do IFrame API 2, 5, 100, 101, 150 ou 153, ou **travado**: 15 s em não-iniciado/buffering. O travado vira o código 900 (nosso).
  O vigia é armado quando `player.tocar` resolve. Ele é desarmado quando o vídeo toca, pausa ou termina, e não dispara com a aba oculta.
- Vídeo gravado: o player pula para o próximo item válido do canal (`pularFalhas`), que começa do 0 *agora*. O relógio da TV
  segue: na próxima sintonia o canal volta ao ponto da grade. O aviso "Programa indisponível, seguindo para o próximo" aparece na faixa
  (nunca sobre o iframe) e em `#aviso`.
- 3 pulos seguidos no mesmo canal → na 4ª falha aparece o "sem sinal" existente, com botão para o próximo canal que funciona. Tocar de verdade zera a contagem, e
  escolher o canal à mão dá nova chance.
- Live 24/7: na 1ª queda o player reconecta o mesmo vídeo; na 2ª, `live.falhou` → vai para a programação gravada do canal, se houver, ou
  "sem sinal".
- Cada falha gera um `erro_player` {canal, codigo, video} para o coletor.

## Coletor (scripts/painel/coletor.py)
- Códigos aceitos: + 153 e 900.
- `video` é opcional, **só em erro_player**, com o formato `[A-Za-z0-9_-]{11}`, e **precisa ser do canal** na grade publicada
  (`Canais.videos()`). Fora disso, o evento recebe 400.
- Tabela `erros_video_hora(hora, canal, video, codigo, n)`, com retenção de 30 dias (a antiga `erros_video`, por dia, só expira). Não guarda IP, UA nem id.
- `GET /api/status-publico` → `{geradoEm, janelaHoras: 24, erros24h: {canal: n}}`. É público e agregado por canal (nada por vídeo
  ou pessoa) e responde com `Cache-Control: max-age=300`.

## Moderação automática por erros (implementada: scripts/moderacao_erros.py + monitorar.py)
- A cada execução do monitor (`publicar.sh monitor|atualizar`, PT e ES), o `monitorar.py` lê **só para leitura**
  (`sqlite ?mode=ro`) o `audiencia.db` ao lado da grade (`/var/lib/sintoniza`; ou `SINTONIZA_AUDIENCIA_DB` / `--erros-db`).
  O `publicar.sh` não muda.
- Regra: **≥ 5 erros 100/101/150 nas últimas 24 h, em ≥ 3 horas distintas** (tabela `erros_video_hora` do coletor).
  Os códigos 2/5/153/900 não contam (aparelho ou rede).
- **Trava contra erro sistêmico**: se um canal fosse perder mais de 30% dos vídeos (mínimo 3) de uma vez, nada sai. O monitor
  registra um aviso no log, porque isso é o player/app ou tráfego de teste, não os vídeos.
- O vídeo sai da grade na própria execução, com o motivo `errosPlayer` no status. A página de status mostra
  "fora por erros do player".
- Estado em **`/var/lib/sintoniza/moderacao-erros.json`**, não em `data/moderacao.json`. As decisões são automáticas e
  temporárias, ficam fora do git (o rsync/`adotar_grade` não as apagam) e não se misturam com a curadoria do dono.
- Reversível:
  - cada bloqueio vale 7 dias desde o último erro; depois o vídeo volta na atualização diária e é testado de novo;
  - `python3 scripts/moderar.py erros` lista os bloqueios;
  - `python3 scripts/moderar.py liberar-erros <id>` devolve o vídeo e impede novo bloqueio por 7 dias.
- **Canais infantis ficam fora** (PR #47): no modo infantil e em canais infantis o app não envia nenhum evento,
  nem `erro_player`, por privacidade de crianças. Por isso esses canais **não têm moderação automática por erros**.
  Vídeos removidos, privados ou com incorporação bloqueada continuam saindo pelo monitor de saúde (YouTube Data API,
  `monitorar.py`); um vídeo que só falha no player (região, travamento) é pulado no aparelho (`js/resiliencia.js`),
  mas não sai da grade sozinho: confira na moderação manual se aparecer reclamação.

## Pré-grade: região
- `montar_grade.episodio_valido` também recusa vídeos com `contentDetails.regionRestriction` que bloqueie os países-alvo:
  **BR** na grade PT, **CO/AR/MX** na grade ES (escolhidos pelo arquivo de fontes, `fontes-es.json`).
- O monitor retira da grade os vídeos que passarem a ter essa restrição, com o motivo "bloqueado na região".
  `embeddable=false` e vídeos privados já eram filtrados antes.

## Tráfego de teste
- `js/audiencia.js` não envia nada em navegador automatizado (`navigator.webdriver`: Playwright e o job "Controle") nem em
  emulador Android (`sdk_gphone…`/`Android SDK built for…` no user agent: o smoke nativo do CI).
- Os testes de UI que conferem eventos interceptam o `/api/evento` e simulam um navegador comum.

## Passos de deploy (manual, fora do repositório vivo)
1. Atualizar o código do painel e **reiniciar o coletor antes de publicar o site**:
   `systemctl restart sintoniza-painel` (com o código antigo, eventos com `video` seriam recusados com 400).
2. Caddy: expor a leitura pública junto do `/api/evento` existente, em `/etc/caddy` (mesmo bloco do site):
   copie o trecho `@statuspub` de `deploy/caddy/painel.caddy` (modelo; o arquivo vivo não é alterado pelo PR).
   Depois, `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`.
3. Conferir: `curl -s https://<site>/api/status-publico` → JSON com `erros24h`.
