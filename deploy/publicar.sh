#!/usr/bin/env bash
# Monitora/atualiza a grade e publica o site. Usado pelos timers do systemd (deploy/systemd/).
#   deploy/publicar.sh monitor     # checagem a cada 6 h (~30 unidades de cota)
#   deploy/publicar.sh atualizar   # atualização diária: uploads novos (~110 unidades)
# Variáveis (padrões de produção):
#   SINTONIZA_REPO=/root/sintoniza      checkout que acompanha a main
#   SINTONIZA_DESTINO=/var/www/sintoniza  pasta servida pelo Caddy
#   SINTONIZA_ESTADO=/var/lib/sintoniza   última grade boa + status.json (fora do git)
#   SINTONIZA_ENV=$SINTONIZA_REPO/.env.local  YOUTUBE_API_KEY e ALERTA_WEBHOOK_URL (opcional)
#   SINTONIZA_DONO=caddy:caddy
set -euo pipefail
MODO="${1:-monitor}"
REPO="${SINTONIZA_REPO:-/root/sintoniza}"
DESTINO="${SINTONIZA_DESTINO:-/var/www/sintoniza}"
ESTADO="${SINTONIZA_ESTADO:-/var/lib/sintoniza}"
ENV_FILE="${SINTONIZA_ENV:-$REPO/.env.local}"
DONO="${SINTONIZA_DONO:-caddy:caddy}"

case "$MODO" in
  monitor) ARGS=() ;;
  atualizar) ARGS=(--completo) ;;
  *) echo "uso: $0 monitor|atualizar" >&2; exit 2 ;;
esac

mkdir -p "$ESTADO" "$DESTINO"
exec 9>"$ESTADO/.lock"
if ! flock -w 900 9; then echo "outra execução do Sintoniza ainda está rodando; desistindo" >&2; exit 75; fi

if [[ -f "$ENV_FILE" ]]; then set -a; . "$ENV_FILE"; set +a; fi
[[ -s "$ESTADO/grade.json" ]] || cp "$REPO/data/grade.json" "$ESTADO/grade.json"

rc=0
python3 "$REPO/scripts/monitorar.py" "${ARGS[@]}" --grade "$ESTADO/grade.json" --status "$ESTADO/status.json" \
  --fontes "$REPO/data/fontes.json" || rc=$?
[[ $rc -ne 0 ]] && echo "monitor terminou com código $rc; publicando a última grade boa" >&2

rsync -a --delete --exclude .git --exclude '.env*' --exclude docs --exclude tests --exclude scripts --exclude deploy \
  --exclude node_modules --exclude /sw.js --exclude data/grade.json --exclude data/status.json "$REPO/" "$DESTINO/"
# sw.js com versão/casca carimbadas: muda só quando a casca (HTML/JS/CSS/fontes/imagens) muda.
# O rsync acima não toca em sw.js (evita servir o modelo sem carimbo); escrevemos só no destino, nunca no repositório.
python3 "$REPO/scripts/carimbar_sw.py" --destino "$DESTINO" --repo "$REPO"
for f in grade.json status.json; do
  [[ -s "$ESTADO/$f" ]] || continue
  cp "$ESTADO/$f" "$DESTINO/data/.$f.tmp" && mv -f "$DESTINO/data/.$f.tmp" "$DESTINO/data/$f"
done
chown -R "$DONO" "$DESTINO"
echo "publicado em $DESTINO ($MODO)"
exit $rc
