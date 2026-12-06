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
- Tabela nova `erros_video(dia, canal, video, codigo, n)`, com retenção de 30 dias. Não guarda IP, UA nem id.
- `GET /api/status-publico` → `{geradoEm, janelaHoras: 24, erros24h: {canal: n}}`. É público e agregado por canal (nada por vídeo
  ou pessoa) e responde com `Cache-Control: max-age=300`.

## Proposta para o monitor/moderar.py (não implementada aqui)
1. No início da execução do `sintoniza-monitor`, ler `Banco.videos_com_erro(dias=7, minimo=N)` direto do SQLite do coletor
   (`SINTONIZA_AUDIENCIA_DB`, só leitura: `file:...?mode=ro`).
2. Para cada (canal, video) com **N ≥ 5 erros 101/150/153/100 em 7 dias** (códigos "não incorporável/removido"; 900 e 5 só contam
   com N ≥ 20, porque podem ser rede ruim), **confirmar na API do YouTube** (`videos.list status.embeddable/privacyStatus`,
   1 unidade a cada 50 ids) antes de agir. Ninguém tira vídeo da grade só porque alguém mandou eventos.
3. Se confirmado, o vídeo sai da grade na próxima montagem, pelo mesmo caminho dos "removidos" do monitor, e entra em `status.json`
   como `videosRemovidos`, com o motivo `erros_player`. A curadoria do W2 continua dona do `moderacao.json`; aqui não se escreve nele.
4. Não confirmado (o erro era do aparelho ou da rede): nada muda; o painel mostra o caso para revisão humana.

## Passos de deploy (manual, fora do repositório vivo)
1. Atualizar o código do painel e **reiniciar o coletor antes de publicar o site**:
   `systemctl restart sintoniza-painel` (com o código antigo, eventos com `video` seriam recusados com 400).
2. Caddy: expor a leitura pública junto do `/api/evento` existente, em `/etc/caddy` (mesmo bloco do site):
   copie o trecho `@statuspub` de `deploy/caddy/painel.caddy` (modelo; o arquivo vivo não é alterado pelo PR).
   Depois, `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`.
3. Conferir: `curl -s https://<site>/api/status-publico` → JSON com `erros24h`.
