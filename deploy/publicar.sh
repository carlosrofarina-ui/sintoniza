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
# Merge com canais novos ou moderação nova vale já na próxima execução (não só no "atualizar" diário):
# adota a grade do repositório se fontes.json/moderacao.json mudaram desde a última vez
# ou se a grade do repo foi validada depois da do ESTADO.
HASH_ENTRADAS="$(cat "$REPO/data/fontes.json" "$REPO/data/moderacao.json" 2>/dev/null | sha256sum | cut -d' ' -f1)"
adotar=0
[[ -s "$ESTADO/grade.json" ]] || adotar=1
[[ "$(cat "$ESTADO/.entradas.sha256" 2>/dev/null)" == "$HASH_ENTRADAS" ]] || adotar=1
if [[ $adotar -eq 0 ]] && python3 - "$REPO/data/grade.json" "$ESTADO/grade.json" <<'PY'
import json, sys
v = lambda p: json.load(open(p, encoding="utf-8")).get("validadoEm", "")
sys.exit(0 if v(sys.argv[1]) > v(sys.argv[2]) else 1)
PY
then adotar=1; fi
if [[ $adotar -eq 1 ]]; then
  cp "$REPO/data/grade.json" "$ESTADO/.grade.json.tmp" && mv -f "$ESTADO/.grade.json.tmp" "$ESTADO/grade.json"
  echo "$HASH_ENTRADAS" > "$ESTADO/.entradas.sha256"
  echo "grade do repositório adotada (fontes/moderação mudaram ou grade do repo mais nova)"
fi

rc=0
python3 "$REPO/scripts/monitorar.py" "${ARGS[@]}" --grade "$ESTADO/grade.json" --status "$ESTADO/status.json" \
  --fontes "$REPO/data/fontes.json" || rc=$?
[[ $rc -ne 0 ]] && echo "monitor terminou com código $rc; publicando a última grade boa" >&2

# O que não é site fica em deploy/rsync-excluir.txt (lista única, testada em scripts/test_publicar.py).
rsync -a --delete --exclude-from "$REPO/deploy/rsync-excluir.txt" "$REPO/" "$DESTINO/"
# sw.js com versão/casca carimbadas: muda só quando a casca (HTML/JS/CSS/fontes/imagens) muda.
# O rsync acima não toca em sw.js (evita servir o modelo sem carimbo); escrevemos só no destino, nunca no repositório.
python3 "$REPO/scripts/carimbar_sw.py" --destino "$DESTINO" --repo "$REPO"
for f in grade.json status.json; do
  [[ -s "$ESTADO/$f" ]] || continue
  cp "$ESTADO/$f" "$DESTINO/data/.$f.tmp" && mv -f "$DESTINO/data/.$f.tmp" "$DESTINO/data/$f"
done
# Páginas de compartilhar /c/<id>/ (prévia Open Graph do WhatsApp) + metas absolutas da home. Falha não derruba a publicação.
# Node por caminho absoluto: a unit do systemd não define PATH. URL pública: SINTONIZA_URL_PUBLICA (.env.local) ou o padrão.
/usr/local/bin/node "$REPO/scripts/gerar-compartilhar.mjs" --grade "$ESTADO/grade.json" --destino "$DESTINO" \
  --base "${SINTONIZA_URL_PUBLICA:-https://sintoniza.38.49.216.109.sslip.io}" || echo "aviso: páginas de compartilhar não geradas" >&2
chown -R "$DONO" "$DESTINO"
echo "publicado em $DESTINO ($MODO)"
exit $rc
