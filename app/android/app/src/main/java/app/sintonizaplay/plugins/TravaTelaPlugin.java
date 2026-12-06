package app.sintonizaplay.plugins;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Trava infantil real: fixação de tela (screen pinning) com Activity.startLockTask()/stopLockTask().
 * Sem permissões no manifesto. Fora do modo "device owner", o Android mostra o aviso de fixação
 * ("App fixado") e bloqueia Início/Recentes/notificações até a tela ser solta.
 * JS: Capacitor.Plugins.TravaTela.fixar() / .soltar() / .estado() — ver js/nativo/trava-tela.js.
 */
@CapacitorPlugin(name = "TravaTela")
public class TravaTelaPlugin extends Plugin {

    @PluginMethod
    public void fixar(PluginCall call) { mudar(call, true); }

    @PluginMethod
    public void soltar(PluginCall call) { mudar(call, false); }

    @PluginMethod
    public void estado(PluginCall call) { call.resolve(resultado()); }

    private void mudar(PluginCall call, boolean fixar) {
        Activity act = getActivity();
        if (act == null) { call.reject("sem activity"); return; }
        act.runOnUiThread(() -> {
            try {
                if (fixar && !fixada()) act.startLockTask();
                else if (!fixar && fixada()) act.stopLockTask();
                call.resolve(resultado());
            } catch (Exception e) {
                call.reject(fixar ? "não foi possível fixar a tela" : "não foi possível soltar a tela", e);
            }
        });
    }

    @SuppressWarnings("deprecation")
    private boolean fixada() {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) return am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
        return am.isInLockTaskMode();
    }

    private JSObject resultado() {
        JSObject r = new JSObject();
        r.put("fixada", fixada());
        return r;
    }
}
