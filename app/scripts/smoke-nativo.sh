#!/usr/bin/env bash
# Smoke test BLOQUEANTE dos recursos nativos no emulador (não depende do YouTube).
# Instala o APK (variante local), abre o app e verifica pelo WebView (CDP via adb) e pelo adb:
#  a) abre sem FATAL EXCEPTION e o shell carrega (document.title "Sintoniza Play…")
#  b) TravaTela.fixar() → estado().fixada === true; soltar() → false
#  c) deep link sintoniza://canal/102 → canal 102 (cantigas) sintonizado
#  d) LocalNotifications.schedule em 10 s → notificação no dumpsys (POST_NOTIFICATIONS via pm grant)
#  e) KeepAwake.keepAwake() → isKeptAwake() true (e FLAG_KEEP_SCREEN_ON na janela); allowSleep() → false
#  f) aviso de favoritos ligado (localStorage) → notificações tipo 'favorito' pendentes + alarme no dumpsys alarm
#  g) widget "Agora no Sintoniza": resumo gravado ao sintonizar; requestPinAppWidget → widget na tela inicial
#     (confirma o diálogo do launcher); troca de programa agendada (alarme); screenshot claro/escuro; toque no
#     widget → deep link abre o canal do widget
# Uso: smoke-nativo.sh <apk> <pasta-saida>. Exit 0 = tudo ok. Tenta 2x (emulador do CI é instável).
set -u
APK="$1"; OUT="$2"; PKG=app.sintonizaplay; PORTA=9222
DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
cdp() { timeout 60 node "$DIR/cdp-webview.mjs" "$PORTA" "$1"; }
log() { echo "[smoke-nativo] $*"; }
falha() { log "FALHA: $*"; return 1; }
espera() { # espera <segundos> <comando...>: repete até dar certo
  local n=$1; shift; for _ in $(seq 1 "$n"); do "$@" >/dev/null 2>&1 && return 0; sleep 1; done; return 1; }

preparar() {
  adb wait-for-device
  until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 2; done
  sleep "${ASSENTAR:-45}"
  adb shell settings put secure lock_to_app_enabled 1
  adb shell input keyevent 82 # desbloqueia a tela
  adb shell svc power stayon true
}

ligar_cdp() {
  local pid=""
  for _ in $(seq 1 60); do pid=$(adb shell pidof $PKG | tr -d '\r'); [ -n "$pid" ] && break; sleep 1; done
  [ -n "$pid" ] || return 1
  adb forward --remove-all >/dev/null 2>&1
  adb forward tcp:$PORTA localabstract:webview_devtools_remote_$pid >/dev/null
  espera 60 curl -sf http://127.0.0.1:$PORTA/json
}

# Diálogo "App is pinned" do SystemUI (ScreenPinningConfirmation): toca em "Got it".
# uiautomator dump --compressed (o dump completo do API 34 às vezes quebra no nafCheck); se não achar,
# toca na posição do botão relativa à tela (canto inferior direito do diálogo).
confirmar_fixacao() {
  adb shell dumpsys window | grep -q ScreenPinningConfirmation || return 0
  adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1
  local alvo; alvo=$(adb shell cat /sdcard/ui.xml 2>/dev/null | grep -oE '(text="(Got it|GOT IT|Entendi)"|resource-id="com.android.systemui:id/screen_pinning_ok_button")[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1)
  if [ -n "$alvo" ]; then
    set -- $(echo "$alvo" | grep -oE '[0-9]+' | tail -4); adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 ))
  else
    set -- $(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr x ' ')
    adb shell input tap $(( $1 * 74 / 100 )) $(( $2 * 944 / 1000 ))
  fi
}

tentativa() {
  local ok=0
  adb uninstall $PKG >/dev/null 2>&1
  adb install -r -g "$APK" || return 1   # -g: concede permissões de runtime (inclui POST_NOTIFICATIONS)
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
  adb logcat -c
  adb shell am start -W -n $PKG/.MainActivity >/dev/null
  ligar_cdp || { falha "CDP do WebView indisponível"; return 1; }

  # a) sem crash + shell carregado
  espera 90 bash -c "node '$DIR/cdp-webview.mjs' $PORTA 'document.title' | grep -q 'Sintoniza Play'" \
    && log "a) ok: título $(cdp 'document.title')" || { falha "a) título não carregou: $(cdp 'document.title' 2>&1)"; ok=1; }
  espera 60 bash -c "node '$DIR/cdp-webview.mjs' $PORTA 'document.querySelectorAll(\".dial-botao\").length > 0' | grep -q true" \
    || log "aviso: grade não carregou (servidor fora?) — c) pode falhar"

  # b) TravaTela (o SystemUI pode pedir confirmação da fixação: toca no botão afirmativo)
  cdp 'Capacitor.Plugins.TravaTela.fixar().then(() => true)' >/dev/null
  fixada=false
  for _ in $(seq 1 20); do
    fixada=$(cdp 'Capacitor.Plugins.TravaTela.estado().then((r) => r.fixada)')
    [ "$fixada" = true ] && break
    confirmar_fixacao
    sleep 1
  done
  lock=$(adb shell dumpsys activity activities | grep -m1 -oE 'mLockTaskModeState=[A-Z]+' | tr -d '\r')
  cdp 'Capacitor.Plugins.TravaTela.soltar().then(() => true)' >/dev/null
  sleep 2
  solta=$(cdp 'Capacitor.Plugins.TravaTela.estado().then((r) => r.fixada)')
  if [ "$fixada" = true ] && [ "$solta" = false ]; then log "b) ok: fixar → fixada=true ($lock); soltar → fixada=false"
  else falha "b) fixar → $fixada ($lock); soltar → $solta"; ok=1; fi

  # c) deep link com o app aberto (onNewIntent → appUrlOpen)
  adb shell am start -W -a android.intent.action.VIEW -d "sintoniza://canal/102" $PKG >/dev/null
  if espera 30 bash -c "node '$DIR/cdp-webview.mjs' $PORTA 'new URL(location.href).searchParams.get(\"canal\")' | grep -q cantigas"; then
    log "c) ok: sintoniza://canal/102 → $(cdp 'location.search') / $(cdp 'document.getElementById("canal-numero").textContent')"
  else falha "c) canal após deep link: $(cdp 'location.search' 2>&1)"; ok=1; fi

  # d) notificação local em 10 s
  adb shell dumpsys notification --noredact > "$OUT/notif-antes.txt" 2>&1
  r=$(cdp "Capacitor.Plugins.LocalNotifications.schedule({ notifications: [{ id: 4242, title: 'Smoke Sintoniza', body: 'lembrete de teste', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true } }] }).then(() => Capacitor.Plugins.LocalNotifications.checkPermissions())" 2>&1)
  log "d) agendado; permissões: $r"
  if espera 90 bash -c "adb shell dumpsys notification --noredact | grep -A40 'pkg=$PKG' | grep -q 'Smoke Sintoniza'"; then log "d) ok: notificação 'Smoke Sintoniza' apareceu no dumpsys"
  else adb shell dumpsys notification --noredact > "$OUT/notif-depois.txt" 2>&1; falha "d) notificação não apareceu em 100 s"; ok=1; fi

  # e) KeepAwake
  k1=$(cdp 'Capacitor.Plugins.KeepAwake.keepAwake().then(() => Capacitor.Plugins.KeepAwake.isKeptAwake()).then((r) => r.isKeptAwake)')
  flag=$(adb shell dumpsys window windows | grep -A12 "$PKG/$PKG.MainActivity" | grep -c KEEP_SCREEN_ON | tr -d '\r')
  k2=$(cdp 'Capacitor.Plugins.KeepAwake.allowSleep().then(() => Capacitor.Plugins.KeepAwake.isKeptAwake()).then((r) => r.isKeptAwake)')
  if [ "$k1" = true ] && [ "$k2" = false ]; then log "e) ok: keepAwake → true (KEEP_SCREEN_ON na janela: $flag); allowSleep → false"
  else falha "e) keepAwake → $k1; allowSleep → $k2"; ok=1; fi

  # f) aviso de favoritos ligado → notificações de "programa começou" agendadas (getPending + dumpsys alarm)
  cdp "(localStorage.setItem('sintoniza:favoritos', JSON.stringify(['dev'])), localStorage.setItem('sintoniza:avisoFavoritos', '1'), location.reload(), true)" >/dev/null 2>&1
  sleep 3; ligar_cdp >/dev/null 2>&1
  nfav=0
  for _ in $(seq 1 45); do
    nfav=$(cdp "Capacitor.Plugins.LocalNotifications.getPending().then((r) => r.notifications.filter((n) => n.extra && n.extra.tipo === 'favorito').length)" 2>/dev/null || echo 0)
    [ "${nfav:-0}" -gt 0 ] 2>/dev/null && break; sleep 1
  done
  adb shell dumpsys alarm > "$OUT/alarm.txt" 2>&1
  nalarm=$(grep -c "$PKG" "$OUT/alarm.txt" | tr -d '\r')
  if [ "${nfav:-0}" -gt 0 ] 2>/dev/null && [ "${nalarm:-0}" -gt 0 ]; then log "f) ok: $nfav aviso(s) de favorito pendentes; $nalarm linha(s) de alarme do app no dumpsys alarm"
  else falha "f) avisos de favorito pendentes: $nfav; alarmes do app no dumpsys: $nalarm"; ok=1; fi

  # g) widget da tela inicial
  wok=0
  numg=$(cdp 'Capacitor.Plugins.Widget.estado().then((r) => r.numero)' 2>&1)
  [ "$numg" = 102 ] && log "g) ok: resumo gravado ao sintonizar (canal $numg)" || { falha "g) resumo do widget: $numg"; wok=1; }
  cdp 'Capacitor.Plugins.Widget.fixar().then((r) => r.pedido)' > "$OUT/widget-pedido.txt" 2>&1
  nw=0
  for _ in $(seq 1 30); do
    nw=$(cdp 'Capacitor.Plugins.Widget.estado().then((r) => r.widgets)' 2>/dev/null || echo 0)
    [ "${nw:-0}" -ge 1 ] 2>/dev/null && break
    adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1
    alvo=$(adb shell cat /sdcard/ui.xml 2>/dev/null | grep -oiE 'text="(Add to home screen|Add automatically|Add|Adicionar|Adicionar automaticamente|Adicionar à tela inicial|Adicionar à tela de início)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1)
    if [ -n "$alvo" ]; then set -- $(echo "$alvo" | grep -oE '[0-9]+' | tail -4); adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); fi
    sleep 1
  done
  adb shell cat /sdcard/ui.xml > "$OUT/widget-dialogo.xml" 2>/dev/null
  if [ "${nw:-0}" -ge 1 ] 2>/dev/null; then log "g) ok: widget na tela inicial ($nw)"; else falha "g) widget não foi colocado (pedido: $(cat "$OUT/widget-pedido.txt"))"; wok=1; fi
  # resumo de outro canal (o 2º do dial), para provar que o toque abre o canal DO WIDGET
  alvo_id=$(cdp '[...document.querySelectorAll(".dial-botao")].map((b) => b.dataset.id).find((id) => id !== "cantigas")' | tr -d '"')
  cdp "Capacitor.Plugins.Widget.salvar({ resumo: JSON.stringify({ v: 1, canal: { id: '$alvo_id', numero: 999, nome: 'Canal do widget' }, link: 'sintoniza://canal/$alvo_id', programas: [{ titulo: 'Programa de teste do widget', inicio: Date.now() - 600000, fim: Date.now() + 1200000 }, { titulo: 'Próximo de teste', inicio: Date.now() + 1200000, fim: Date.now() + 3000000 }] }) }).then(() => true)" > /dev/null
  adb shell am broadcast -n $PKG/.widget.AgoraWidget -a app.sintonizaplay.widget.TROCA > /dev/null
  adb shell dumpsys alarm > "$OUT/alarm-widget.txt" 2>&1
  grep -q 'app.sintonizaplay.widget.TROCA' "$OUT/alarm-widget.txt" && log "g) ok: troca de programa agendada (alarme inexato RTC)" || { falha "g) alarme de troca não agendado"; wok=1; }
  adb shell input keyevent KEYCODE_HOME; sleep 3
  adb shell cmd uimode night no >/dev/null; sleep 3
  adb exec-out screencap -p > "$OUT/widget-claro.png"
  adb shell cmd uimode night yes >/dev/null; sleep 4
  adb exec-out screencap -p > "$OUT/widget-escuro.png"
  adb shell cmd uimode night no >/dev/null; sleep 3
  adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1
  adb shell cat /sdcard/ui.xml > "$OUT/widget-home.xml" 2>/dev/null
  wb=$(grep -oE 'text="Programa de teste do widget"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' "$OUT/widget-home.xml" | head -1)
  if [ -n "$wb" ]; then
    log "g) ok: widget mostra o programa do resumo"
    set -- $(echo "$wb" | grep -oE '[0-9]+' | tail -4); adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 ))
    if espera 30 bash -c "node '$DIR/cdp-webview.mjs' $PORTA 'new URL(location.href).searchParams.get(\"canal\")' | grep -q '\"$alvo_id\"'"; then
      log "g) ok: toque no widget → app no canal $alvo_id"
    else falha "g) toque no widget → canal $(cdp 'location.search' 2>&1) (esperado $alvo_id)"; wok=1; fi
  else falha "g) texto do widget não encontrado na tela inicial"; wok=1; fi
  [ $wok = 0 ] || ok=1

  # a) de novo, no fim: nenhum crash durante todo o teste
  adb logcat -d > "$OUT/logcat.txt"
  # só crashes do app (o uiautomator do sistema também pode registrar FATAL EXCEPTION próprio)
  if grep -A2 'FATAL EXCEPTION' "$OUT/logcat.txt" | grep -q "Process: $PKG"; then grep -A20 'FATAL EXCEPTION' "$OUT/logcat.txt" | grep -A18 "Process: $PKG" | head -40; falha "a) FATAL EXCEPTION no logcat"; ok=1
  else log "a) ok: logcat sem FATAL EXCEPTION"; fi
  adb exec-out screencap -p > "$OUT/tela.png" 2>/dev/null
  return $ok
}

preparar
for n in 1 2; do
  log "=== tentativa $n ==="
  if tentativa; then log "TUDO OK (tentativa $n)"; exit 0; fi
  mkdir -p "$OUT/tentativa-$n" && mv "$OUT"/*.txt "$OUT"/*.png "$OUT/tentativa-$n/" 2>/dev/null
done
log "FALHOU nas 2 tentativas"; exit 1
