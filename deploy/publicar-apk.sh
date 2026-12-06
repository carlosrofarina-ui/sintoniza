#!/usr/bin/env bash
# Publica o APK release mais recente (pré-release "teste-*" do GitHub) para download direto.
# Rodado pelo coordenador, não por timer:  deploy/publicar-apk.sh
# Variáveis:
#   SINTONIZA_APK_DESTINO=/var/www/sintoniza-app   pasta servida (o Caddy precisa apontar para ela)
#   SINTONIZA_GH_REPO=carlosrofarina-ui/sintoniza
#   SINTONIZA_DONO=caddy:caddy
# Gera sintoniza-play-local.apk, sintoniza-play-remota.apk e index.html (pt-BR) com versão e data.
set -euo pipefail
DESTINO="${SINTONIZA_APK_DESTINO:-/var/www/sintoniza-app}"
REPO_GH="${SINTONIZA_GH_REPO:-carlosrofarina-ui/sintoniza}"
DONO="${SINTONIZA_DONO:-caddy:caddy}"

TAG="$(gh release list -R "$REPO_GH" --limit 50 --json tagName,isPrerelease,createdAt \
  -q '[.[] | select(.isPrerelease and (.tagName | startswith("teste-")))] | sort_by(.createdAt) | last | .tagName // empty')"
[[ -n "$TAG" ]] || { echo "nenhum pré-release teste-* encontrado em $REPO_GH" >&2; exit 1; }
TITULO="$(gh release view "$TAG" -R "$REPO_GH" --json name -q .name)"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
gh release download "$TAG" -R "$REPO_GH" -p 'sintoniza-play-*.apk' -D "$TMP"
for v in local remota; do [[ -s "$TMP/sintoniza-play-$v.apk" ]] || { echo "faltou sintoniza-play-$v.apk em $TAG" >&2; exit 1; }; done

DATA="$(date '+%d/%m/%Y %H:%M')"
esc() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
TAG_H="$(printf %s "$TAG" | esc)"; TITULO_H="$(printf %s "$TITULO" | esc)"
tam() { du -h "$1" | cut -f1; }
cat > "$TMP/index.html" <<HTML
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sintoniza Play — APK de teste</title>
</head>
<body>
<main>
<h1>Sintoniza Play — APK de teste</h1>
<p>Versão: <strong>${TITULO_H}</strong> (${TAG_H}). Publicado em ${DATA}.</p>
<h2>Baixar</h2>
<ul>
<li><a href="sintoniza-play-local.apk">sintoniza-play-local.apk</a> ($(tam "$TMP/sintoniza-play-local.apk")) — app com a casca embutida; abre mesmo sem internet.</li>
<li><a href="sintoniza-play-remota.apk">sintoniza-play-remota.apk</a> ($(tam "$TMP/sintoniza-play-remota.apk")) — app que abre o site direto do servidor.</li>
</ul>
<h2>Como instalar no Android</h2>
<ol>
<li>Abra esta página no celular (ou na TV) e toque no APK que quer testar.</li>
<li>Se o Android avisar, permita “Instalar apps desconhecidos” para o navegador e confirme.</li>
<li>Abra o “Sintoniza Play”. O primeiro canal deve começar a tocar sem som em alguns segundos.</li>
<li>As duas versões têm o mesmo nome e não convivem: para trocar, desinstale a atual antes.</li>
<li>Para atualizar, baixe de novo e instale por cima (os dados ficam).</li>
</ol>
<p>Versão de teste, fora da Play Store.</p>
</main>
</body>
</html>
HTML

mkdir -p "$DESTINO"
for f in sintoniza-play-local.apk sintoniza-play-remota.apk index.html; do
  cp "$TMP/$f" "$DESTINO/.$f.tmp" && mv -f "$DESTINO/.$f.tmp" "$DESTINO/$f"
done
chown -R "$DONO" "$DESTINO"
echo "publicado $TAG em $DESTINO"
