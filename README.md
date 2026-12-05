# Sintoniza Play

[![Testes](https://github.com/carlosrofarina-ui/sintoniza/actions/workflows/testes.yml/badge.svg)](https://github.com/carlosrofarina-ui/sintoniza/actions/workflows/testes.yml)

TV ao vivo com canais do YouTube, em PT-BR (ES em breve). Site estático: HTML, CSS e JS puros (ES modules), sem build.

## Rodar localmente
```sh
python3 -m http.server 8080   # abra http://localhost:8080/  (kids: /?modo=kids)
```

## Testes
```sh
npm test          # JS (node --test, sem dependências)
npm run test:py   # Python (unittest)
SHOTS=/tmp/shots node scripts/verificar-ui.mjs   # axe + CSP + screenshots (playwright, servidor em :8080)
SHOTS=/tmp/shots node tests/sw-atualizacao.mjs   # SW: publica A e B com publicar.sh em pasta temporária e confere a atualização
SHOTS=/tmp/shots node tests/ui-anuncios.mjs      # anúncios: nunca em canal kids, fora do player (BASE=... opcional)
python3 scripts/montar_grade.py --validar data/grade.json
```

## Como funciona
- **Ao vivo**: `js/agenda.js` calcula `(agora − época) mod duraçãoTotal` e inicia o vídeo no `startSeconds` certo; todos veem o mesmo ponto.
- **Grade**: `data/grade.json`. Para regenerar com a YouTube Data API v3 (só vídeos `embeddable`): `YOUTUBE_API_KEY=... python3 scripts/montar_grade.py` (fontes em `data/fontes.json`). A chave fica em `.env.local` (ignorado pelo git). A grade guarda `validadoEm`; cada canal tem ~24 h de vídeos públicos, incorporáveis, não-live e ≥ 60 s.
- **Cache**: `js/cache.js` guarda a grade no localStorage e checa o ETag com `HEAD`; sem rede, usa a cópia salva. PWA com `sw.js`.
- **Modo kids** (`?modo=kids`): só canais infantis, conforto sensorial, prancha de comunicação com voz (speechSynthesis), saída com pergunta para adultos. Nunca exibe anúncios.
- **i18n**: `i18n/pt-BR.json`; `i18n/es.json` é esqueleto (vazio → cai no PT). Idioma por `?lang=es` ou pelo navegador.
- **Anúncios**: desligados em `config.json`. Ver `docs/anuncios-csp.md`.
- **CSP** estrita sem `unsafe-inline` (`<meta>` + exemplo em `_headers`).

- **Marca e visual**: logo e ícones recriados em SVG próprio (`img/icone.svg`, `img/icone-mono.svg`, `img/logo-horizontal.svg`), PNG 192/512/maskable e apple-touch-icon gerados do SVG. Fontes self-hosted em `fonts/` (Chakra Petch e Manrope, OFL). Microinterações em `js/movimento.js`: luz que segue o cursor, revelação ao rolar, parallax do hero e estática na troca de canal. Tudo isso fica desligado com `prefers-reduced-motion`, no modo kids e com conforto sensorial.
- **Guia em grade (EPG)**: `js/grade-tempo.js` (cálculos puros) + `js/epg.js` (renderização virtualizada, `role="grid"`).

## Moderação de conteúdo e classificação +14

A grade puxa uploads automaticamente; `data/moderacao.json` (versionado) define o que **não** vai ao ar.
`scripts/montar_grade.py` e `scripts/monitorar.py` aplicam as regras a cada montagem/checagem: o item
bloqueado sai da programação sem mudar o que está passando agora, e `status.json` registra quantos foram
filtrados por canal e motivo (`bloqueado`, `palavra`, `kidsNaoInfantil`, `kidsDuracao`) — visível em `saude.html`.

- `bloqueioVideos`: vídeos vetados pelo dono (ID + motivo + data).
- `bloqueioPalavras.todos` / `.kids`: palavras e expressões proibidas em título/descrição (pt/en/es),
  comparadas sem maiúsculas/acentos e por palavra inteira; a lista `kids` vale só nos canais infantis.
- `kids`: exige `madeForKids` e duração ≤ 60 min, salvo `coletaneasPermitidas` (IDs, fontes ou termos de título).
- `classificacao`: `"livre"` ou `"14"` por canal (`canais`) ou por criador (`fontes`, nome ou channelId).
  Canal +14 mostra o selo no guia, na barra do player e no dial, e **nunca** aparece no modo kids.

### Como o dono bloqueia um vídeo

Peça ao bot (Claude Code no servidor/repositório), por exemplo: *"bloqueie o vídeo
https://youtu.be/XXXXXXXXXXX, motivo: violência"*. O bot roda, faz commit e abre PR:

```sh
python3 scripts/moderar.py bloquear https://youtu.be/XXXXXXXXXXX --motivo "violência"
python3 scripts/moderar.py desbloquear XXXXXXXXXXX
python3 scripts/moderar.py listar
python3 scripts/moderar.py classificar "Nome do criador" 14   # ou livre
```

O vídeo sai da grade na próxima checagem do monitor (até 6 h) — ou na hora, rodando `scripts/monitorar.py` manualmente.

## Monitoramento, canais 24h ao vivo e publicação
- **Canais 24h ao vivo**: um canal em `data/fontes.json` pode ter `"live": {"channelId", "preferir"}`. O monitor lê a playlist de lives do canal (`UULV…`, 2 unidades, sem `search.list`) e grava em `grade.json` a live no ar (`liveBroadcastContent == "live"`, pública, incorporável). Com live no ar o canal toca a transmissão (sem `startSeconds`) e o EPG mostra "24h ao vivo"; se a live cair (erro ou fim no player, ou monitor marca `noAr: false`) o canal volta sozinho para a programação gravada. Hoje: 400 Lo-fi & Foco (Lofi Girl) e 402 Jazz & Chill (Chillhop).
- **`scripts/monitorar.py`** (a cada 6 h): `videos.list` em lotes de 50 para todos os vídeos da grade, `channels.list` em lote para os criadores e as lives. Itens mortos saem e o canal ganha um `deslocamento` (s) para que o que está no ar agora não mude (`js/agenda.js` usa a mesma fórmula). Gera `data/status.json` (estado `ok`/`degradado`/`fora`, horas, removidos, live, última checagem, cota). Degradado: < 12 h ou criador com erro; fora: 0 vídeos válidos. Falha da API não grava nada (fica a última grade boa).
- **`--completo`** (diário, 04:00 de Brasília): puxa uploads novos de forma incremental (1ª página de cada criador, só consulta IDs novos); canais novos, curtos ou com criadores trocados são remontados com `montar_grade.py`. `--completo --reconstruir` remonta tudo (~230 unidades).
- **Cota**: checagem ≈ 29 unidades, atualização ≈ 113 → ≈ 230/dia (limite 10.000).
- **Alertas**: quando um canal passa a `degradado` ou `fora`, o monitor loga no journald e, se `ALERTA_WEBHOOK_URL` estiver em `.env.local`, faz POST JSON `{canal, nome, de, para, motivo}`.
- **Página de saúde**: `saude.html` (noindex, link no rodapé) lê `data/status.json`.
- **Publicação** (`deploy/publicar.sh monitor|atualizar`): com `flock` (uma execução por vez), roda o monitor sobre o estado em `/var/lib/sintoniza` (fora do git), faz `rsync` de `/root/sintoniza` para `/var/www/sintoniza` (sem `.git`, `.env*`, `docs`, `tests`, `scripts`, `deploy`, `node_modules`), copia `grade.json`/`status.json` do estado e faz `chown -R caddy:caddy`. Variáveis `SINTONIZA_REPO`, `SINTONIZA_DESTINO`, `SINTONIZA_ESTADO`, `SINTONIZA_ENV` permitem testar numa pasta temporária.
- **systemd**: `deploy/systemd/sintoniza-monitor.{service,timer}` (01/07/13/19 h) e `sintoniza-atualizar.{service,timer}` (04 h), fuso America/Sao_Paulo. Instalação: `install -m 644 deploy/systemd/sintoniza-* /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now sintoniza-monitor.timer sintoniza-atualizar.timer`. Os serviços executam `/root/sintoniza/deploy/publicar.sh`, então **só passam a valer depois do merge na main e de `git pull` em `/root/sintoniza`**; antes disso cada disparo falha sem tocar em `/var/www/sintoniza`. Logs: `journalctl -u sintoniza-monitor -u sintoniza-atualizar`.

Documentação: `docs/pesquisa-tunegrid.md`, `docs/superpowers/specs/`, `docs/superpowers/plans/`.
