#!/usr/bin/env bash
# Monitora/atualiza a grade e publica o site. Usado pelos timers do systemd (deploy/systemd/).
#   deploy/publicar.sh monitor     # checagem a cada 6 h (~30 unidades de cota por grade)
#   deploy/publicar.sh atualizar   # atualização diária: uploads novos (~110 unidades por grade)
#   deploy/publicar.sh site        # só build + publicação a partir da última grade boa do ESTADO: 0 unidades
#                                  # (não roda monitorar.py nem fala com a YouTube Data API; use depois de um merge)
# Grades: PT (data/fontes.json), ES (data/fontes-es.json) e EN (data/fontes-en.json), no mesmo lock e nos mesmos timers.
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
  site) ARGS=() ;;
  *) echo "uso: $0 monitor|atualizar|site" >&2; exit 2 ;;
esac

mkdir -p "$ESTADO" "$DESTINO"
exec 9>"$ESTADO/.lock"
if ! flock -w 900 9; then echo "outra execução do Sintoniza ainda está rodando; desistindo" >&2; exit 75; fi

if [[ -f "$ENV_FILE" ]]; then set -a; . "$ENV_FILE"; set +a; fi
# Uma grade por idioma (item 37): sufixo "" = PT (data/fontes.json → grade.json/status.json) e
# "-es" = espanhol (data/fontes-es.json → grade-es.json/status-es.json) e "-en" = inglês (fontes-en.json →
# grade-en.json/status-en.json). Moderação compartilhada.
# Cada grade tem seu próprio hash de entradas no ESTADO; um idioma que falha não impede o outro.
GRADES=("" "-es" "-en")

# Merge com canais novos ou moderação nova vale já na próxima execução (não só no "atualizar" diário):
# adota a grade do repositório se fontes/moderação mudaram desde a última vez
# ou se a grade do repo foi validada depois da do ESTADO.
adotar_grade() {
  local suf="$1" fontes="$REPO/data/fontes$1.json" repo_grade="$REPO/data/grade$1.json" est_grade="$ESTADO/grade$1.json"
  local hash_arq="$ESTADO/.entradas$1.sha256" hash adotar=0
  hash="$(cat "$fontes" "$REPO/data/moderacao.json" 2>/dev/null | sha256sum | cut -d' ' -f1)"
  [[ -s "$est_grade" ]] || adotar=1
  [[ "$(cat "$hash_arq" 2>/dev/null)" == "$hash" ]] || adotar=1
  if [[ $adotar -eq 0 ]] && python3 - "$repo_grade" "$est_grade" <<'PY'
import json, sys
v = lambda p: json.load(open(p, encoding="utf-8")).get("validadoEm", "")
sys.exit(0 if v(sys.argv[1]) > v(sys.argv[2]) else 1)
PY
  then adotar=1; fi
  if [[ $adotar -eq 1 ]]; then
    cp "$repo_grade" "$est_grade.tmp" && mv -f "$est_grade.tmp" "$est_grade"
    echo "$hash" > "$hash_arq"
    echo "grade$suf do repositório adotada (fontes/moderação mudaram ou grade do repo mais nova)"
  fi
}

rc=0
for suf in "${GRADES[@]}"; do
  [[ -f "$REPO/data/fontes$suf.json" ]] || continue
  adotar_grade "$suf"  # só copia arquivos (sem rede): merge com canais/moderação novos aparece também no modo site
  [[ "$MODO" == site ]] && continue  # modo site: nenhum monitor, nenhuma chamada à API
  r=0
  python3 "$REPO/scripts/monitorar.py" "${ARGS[@]}" --grade "$ESTADO/grade$suf.json" --status "$ESTADO/status$suf.json" \
    --fontes "$REPO/data/fontes$suf.json" || r=$?
  if [[ $r -ne 0 ]]; then echo "monitor (grade$suf) terminou com código $r; publicando a última grade boa" >&2; rc=$r; fi
done

# Build de produção (scripts/build.mjs → $REPO/dist: JS/CSS minificados, com hash e licença; ver docs/protecao.md).
# Publica-se só o dist/. Se o build falhar (ex.: faltou `npm ci` no servidor), a casca publicada fica como está
# e a grade continua sendo atualizada abaixo.
NODE="${SINTONIZA_NODE:-/usr/local/bin/node}"
if "$NODE" "$REPO/scripts/build.mjs" --saida "$REPO/dist"; then
  # O que não vai para o destino fica em deploy/rsync-excluir.txt (lista única, testada em scripts/test_publicar.py).
  rsync -a --delete --exclude-from "$REPO/deploy/rsync-excluir.txt" "$REPO/dist/" "$DESTINO/"
else
  echo "aviso: build de produção falhou; casca publicada mantida (rode npm ci em $REPO)" >&2
fi
# sw.js com versão/casca carimbadas: muda só quando a casca (HTML/JS/CSS/fontes/imagens) muda.
# O rsync acima não toca em sw.js (evita servir o modelo sem carimbo); escrevemos só no destino, nunca no repositório.
python3 "$REPO/scripts/carimbar_sw.py" --destino "$DESTINO" --repo "$REPO"
for suf in "${GRADES[@]}"; do
  for f in "grade$suf.json" "status$suf.json"; do
    [[ -s "$ESTADO/$f" ]] || continue
    cp "$ESTADO/$f" "$DESTINO/data/.$f.tmp" && mv -f "$DESTINO/data/.$f.tmp" "$DESTINO/data/$f"
  done
done
# Marca d'água nas grades publicadas (licença + id; scripts/detectar-copia.md). Falha não derruba a publicação.
for g in "$DESTINO"/data/grade*.json; do
  [[ -s "$g" ]] && { python3 "$REPO/scripts/marcar_grade.py" "$g" "$g" || echo "aviso: $g sem marca" >&2; }
done
# Páginas de compartilhar /c/<id>/ (PT), /es/c/<id>/ + /es/ (ES) e /en/c/<id>/ + /en/ (EN): prévia Open Graph do WhatsApp; metas absolutas da home.
# Falha não derruba a publicação. Node por caminho absoluto: a unit do systemd não define PATH.
# URL pública: SINTONIZA_URL_PUBLICA (.env.local) ou o padrão.
BASE_PUBLICA="${SINTONIZA_URL_PUBLICA:-https://sintoniza.38.49.216.109.sslip.io}"
"$NODE" "$REPO/scripts/gerar-compartilhar.mjs" --grade "$ESTADO/grade.json" --destino "$DESTINO" \
  --base "$BASE_PUBLICA" || echo "aviso: páginas de compartilhar não geradas" >&2
for idi in es en; do
  [[ -s "$ESTADO/grade-$idi.json" ]] || continue
  "$NODE" "$REPO/scripts/gerar-compartilhar.mjs" --grade "$ESTADO/grade-$idi.json" --destino "$DESTINO" \
    --base "$BASE_PUBLICA" --idioma "$idi" || echo "aviso: páginas de compartilhar ${idi^^} não geradas" >&2
done
# Páginas por programa /p/<videoId>/, /es/p/<videoId>/ e /en/p/<videoId>/: só o que passa nos próximos
# SINTONIZA_PROGRAMAS_DIAS dias (padrão 3; as demais são removidas). Sem API.
"$NODE" "$REPO/scripts/gerar-programas.mjs" --grade "$ESTADO/grade.json" --destino "$DESTINO" \
  --base "$BASE_PUBLICA" || echo "aviso: páginas de programa não geradas" >&2
for idi in es en; do
  [[ -s "$ESTADO/grade-$idi.json" ]] || continue
  "$NODE" "$REPO/scripts/gerar-programas.mjs" --grade "$ESTADO/grade-$idi.json" --destino "$DESTINO" \
    --base "$BASE_PUBLICA" --idioma "$idi" || echo "aviso: páginas de programa ${idi^^} não geradas" >&2
done
# SEO: sitemap.xml + robots.txt (lista /c/, /es/c/, /en/c/ e, se existirem, /p/, /es/p/, /en/p/). Fica por último, depois de
# todo gerador de páginas. Sem rede; falha não derruba a publicação.
"$NODE" "$REPO/scripts/gerar-sitemap.mjs" --destino "$DESTINO" --base "$BASE_PUBLICA" || echo "aviso: sitemap não gerado" >&2
chown -R "$DONO" "$DESTINO"
echo "publicado em $DESTINO ($MODO)"
exit $rc
