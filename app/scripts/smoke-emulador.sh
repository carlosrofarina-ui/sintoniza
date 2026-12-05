#!/usr/bin/env bash
# Smoke test no emulador: instala o APK, abre o app e espera o player do YouTube
# chegar a PLAYING (log "[sintoniza-app] yt-estado 1" vindo de nativo/diagnostico.js).
# Uso: smoke-emulador.sh <apk> <pasta-saida>
set -u
APK="$1"; OUT="$2"; ESPERA="${ESPERA:-180}"
mkdir -p "$OUT"
adb wait-for-device
adb install -r "$APK"
adb logcat -c
adb shell am start -n app.sintonizaplay/.MainActivity
ok=1
for i in $(seq 1 "$ESPERA"); do
  if adb logcat -d -s Capacitor/Console:* chromium:* | grep -q '\[sintoniza-app\] yt-estado 1'; then ok=0; break; fi
  sleep 1
done
sleep 5 # deixa o vídeo andar antes da captura
adb exec-out screencap -p > "$OUT/tela.png"
adb logcat -d > "$OUT/logcat-completo.txt"
grep -E 'sintoniza-app|Capacitor/Console|chromium' "$OUT/logcat-completo.txt" > "$OUT/logcat-app.txt" || true
echo "--- logcat (app) ---"; grep 'sintoniza-app' "$OUT/logcat-app.txt" || echo "(nenhuma linha [sintoniza-app])"
if [ $ok -eq 0 ]; then echo "PLAYING confirmado após ${i}s"; else echo "FALHA: player não chegou a PLAYING em ${ESPERA}s"; fi
exit $ok
