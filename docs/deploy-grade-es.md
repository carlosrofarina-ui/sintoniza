# Grade em espanhol: o que muda no servidor (item 37)

O repositório já traz tudo; no servidor só há **um** ajuste manual (a unit do painel). Os timers não mudam.

## O que mudou no repositório
- `deploy/publicar.sh`: repete o ciclo para cada grade (`""` = PT, `-es` = ES), no **mesmo lock** e nos **mesmos
  timers** (`sintoniza-monitor.timer` 4×/dia, `sintoniza-atualizar.timer` 04:00):
  1. adota a grade do repo se `data/fontes-es.json` ou `data/moderacao.json` mudaram (hash próprio em
     `/var/lib/sintoniza/.entradas-es.sha256`) ou se a do repo foi validada depois;
  2. `monitorar.py --grade /var/lib/sintoniza/grade-es.json --status /var/lib/sintoniza/status-es.json --fontes data/fontes-es.json`
     (com `--completo` no modo `atualizar`); se um idioma falhar, o outro segue e a última grade boa é publicada;
  3. copia `grade-es.json` e `status-es.json` para `/var/www/sintoniza/data/`;
  4. `gerar-compartilhar.mjs --idioma es`: páginas `/es/c/<id>/` e a prévia `/es/index.html`.
- `deploy/rsync-excluir.txt`: protege `/es`, `data/grade-es.json` e `data/status-es.json` do `--delete`.
- `deploy/systemd/sintoniza-painel.service`: `SINTONIZA_GRADE` → `SINTONIZA_GRADES` (lista com `:`), para o coletor
  aceitar os ids `-es` e o painel mostrar os canais ES. Sem a mudança, o código já usa as duas grades por padrão,
  **mas a unit atual define `SINTONIZA_GRADE` só com a PT**, que tem prioridade: por isso a unit precisa ser atualizada.

## Cota da API
~370 → ~600 unidades/dia (a grade ES tem 10 canais; monitor ~27/execução, atualização diária ~140). Limite: 10.000.

## Passo a passo (depois do merge)
```sh
cd /root/sintoniza && git pull --ff-only            # checkout que acompanha a main
# 1) unit do painel (única mudança manual)
cp deploy/systemd/sintoniza-painel.service /etc/systemd/system/sintoniza-painel.service
systemctl daemon-reload && systemctl restart sintoniza-painel
systemctl show sintoniza-painel -p Environment | tr ' ' '\n' | grep SINTONIZA_GRADES
# 2) primeira publicação das duas grades (não espera o timer)
systemctl start sintoniza-monitor.service && journalctl -u sintoniza-monitor -n 40 --no-pager
#    esperado: "grade-es do repositório adotada" e as 10 linhas dos canais *-es
# 3) conferir
ls /var/www/sintoniza/data/grade-es.json /var/www/sintoniza/data/status-es.json /var/www/sintoniza/es/index.html
ls /var/www/sintoniza/es/c/                       # 10 pastas *-es
curl -s https://sintoniza.38.49.216.109.sslip.io/es/c/futbol-es/ | grep -o 'og:locale" content="[^"]*'   # es_419
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://sintoniza.38.49.216.109.sslip.io/api/evento \
  -H 'Content-Type: application/json' -d '{"tipo":"sintonia","canal":"futbol-es","plataforma":"site","idioma":"es"}'   # 204
```
Timers: **nenhuma mudança** (`systemctl list-timers 'sintoniza-*'`). Caddy: nenhuma mudança (`/es/` e `/es/c/` são
arquivos estáticos). App Android: o próximo APK já embute `data/grade-es.json` e lê a grade ES do servidor.

## Reverter
`git revert` do merge + `systemctl start sintoniza-monitor.service`. Os arquivos `-es` que sobrarem em
`/var/www/sintoniza` são inofensivos (nada aponta para eles); para limpar: `rm -r /var/www/sintoniza/es
/var/www/sintoniza/data/{grade,status}-es.json /var/lib/sintoniza/{grade-es.json,status-es.json,.entradas-es.sha256}`.

## Publicar só o site depois de um merge (0 unidades da API)

`deploy/publicar.sh site` refaz o build do `dist/`, publica, carimba o `sw.js` e gera as páginas `/c/` e `/es/c/`
a partir da última grade boa do ESTADO, com o mesmo lock e as mesmas guardas. **Não** roda `monitorar.py` nem
fala com a YouTube Data API. Se o merge mudou fontes ou moderação, a grade do repositório é adotada (só cópia
de arquivo, sem rede), como nos outros modos. Use este modo depois de cada merge; o monitor fica nos timers.

Instalar a unit (uma vez, como root no servidor):

    cp /root/sintoniza/deploy/systemd/sintoniza-publicar-site.service /etc/systemd/system/
    systemctl daemon-reload

Depois de cada merge:

    git -C /root/sintoniza pull --ff-only && systemctl start sintoniza-publicar-site.service
    journalctl -u sintoniza-publicar-site.service -n 20 --no-pager
