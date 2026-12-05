#!/usr/bin/env bash
# Smoke test no emulador: instala o APK, abre o app e espera o player do YouTube
# chegar a PLAYING (log "[sintoniza-app] yt-estado 1" vindo de nativo/diagnostico.js).
# Uso: smoke-emulador.sh <apk> <pasta-saida>
set -u
APK="$1"; OUT="$2"; ESPERA="${ESPERA:-300}"
mkdir -p "$OUT"
adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 2; done
sleep "${ASSENTAR:-60}" # o emulador do CI fica sobrecarregado (ANRs do sistema) logo após o boot
adb install -r "$APK"
adb logcat -c
abrir() {
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1
  adb shell am start -n app.sintonizaplay/.MainActivity >/dev/null
}
abrir
ok=1
for i in $(seq 1 "$ESPERA"); do
  # reabre se um diálogo do sistema ou ANR tirou o app da frente
  if [ $((i % 20)) -eq 0 ] && ! adb shell dumpsys activity activities | grep -q 'ResumedActivity.*app.sintonizaplay'; then echo "reabrindo ($i s)"; abrir; fi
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
