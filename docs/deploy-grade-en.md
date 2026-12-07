# Grade em inglês: o que muda no servidor (roadmap v3)

Mesmo padrão da grade ES (`docs/deploy-grade-es.md`). O repositório já traz tudo. No servidor há **um** ajuste
manual, na unit do painel (`SINTONIZA_GRADES`), e um opcional, no Caddy. Os timers não mudam.

## O que mudou no repositório
- `deploy/publicar.sh`: `GRADES=("" "-es" "-en")`. A grade EN segue o mesmo ciclo (adotar → monitorar → copiar), no mesmo lock e nos
  mesmos timers. As páginas `/en/c/<id>/` e a prévia `/en/index.html` saem de `gerar-compartilhar.mjs --idioma en`.
- `deploy/rsync-excluir.txt`: protege `/en`, `data/grade-en.json` e `data/status-en.json` do `--delete`.
- `deploy/systemd/sintoniza-painel.service`: `SINTONIZA_GRADES` ganha `/var/www/sintoniza/data/grade-en.json`, para o
  coletor aceitar os ids `-en` (e `idioma: "en"`) e o painel mostrar os canais EN.
- `deploy/caddy/protecao.caddy` (modelo, comentado): o limite de leitura das grades inclui `/data/grade-en.json`.
- Site: seletor PT/ES/EN, `?lang=en`, navegador `en-*` → EN, `i18n/en.json` completo e `hreflang` na home. A home PT
  tem os `hreflang` reescritos para a URL pública pelo `gerar-compartilhar.mjs`.

## Cota da API
A fase 1 (1 canal) soma ~4 unidades por execução do monitor. Com 4–6 canais (fase 2), fica em ~+15 por execução e ~+60
na atualização diária.

## Passo a passo (depois do merge), como root no servidor
```sh
cd /root/sintoniza && git pull --ff-only
# 1) unit do painel: SINTONIZA_GRADES com a grade EN
cp deploy/systemd/sintoniza-painel.service /etc/systemd/system/sintoniza-painel.service
systemctl daemon-reload && systemctl restart sintoniza-painel
systemctl show sintoniza-painel -p Environment | tr ' ' '\n' | grep SINTONIZA_GRADES   # deve terminar em grade-en.json
# 2) primeira publicação (sem esperar o timer)
systemctl start sintoniza-monitor.service && journalctl -u sintoniza-monitor -n 40 --no-pager
#    esperado: "grade-en do repositório adotada" e a linha do lofi-en
# 3) conferir
ls /var/www/sintoniza/data/grade-en.json /var/www/sintoniza/data/status-en.json /var/www/sintoniza/en/index.html
curl -s https://sintoniza.38.49.216.109.sslip.io/en/c/lofi-en/ | grep -o 'og:locale" content="[^"]*'   # en_US
curl -s https://sintoniza.38.49.216.109.sslip.io/ | grep -o 'hreflang="[^"]*" href="[^"]*"'
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://sintoniza.38.49.216.109.sslip.io/api/evento \
  -H 'Content-Type: application/json' -d '{"tipo":"sintonia","canal":"lofi-en","plataforma":"site","idioma":"en"}'   # 204
```
Caddy (opcional, só se você usa o bloco de limite de `deploy/caddy/protecao.caddy`): no `/etc/caddy/Caddyfile`, inclua
`/data/grade-en.json` na linha `path /data/grade.json /data/grade-es.json`. Depois rode
`caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`.
`/en/` e `/en/c/` são arquivos estáticos e não precisam de regra.

## Reverter
`git revert` do merge + `systemctl start sintoniza-monitor.service`. Para limpar os arquivos que sobram:
`rm -r /var/www/sintoniza/en /var/www/sintoniza/data/{grade,status}-en.json /var/lib/sintoniza/{grade-en.json,status-en.json,.entradas-en.sha256}`.
