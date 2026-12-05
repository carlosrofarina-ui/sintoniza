package app.sintonizaplay.travatela

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Trava infantil real: fixação de tela (screen pinning) com Activity.startLockTask()/stopLockTask().
 * Sem permissões no manifesto. Fora do modo "device owner", o Android mostra o aviso de fixação
 * ("App fixado") e o sistema bloqueia Início/Recentes/notificações até a tela ser solta.
 * JS: Capacitor.Plugins.TravaTela.fixar() / .soltar() / .estado() — ver js/nativo/trava-tela.js.
 */
@CapacitorPlugin(name = "TravaTela")
class TravaTelaPlugin : Plugin() {

    @PluginMethod
    fun fixar(call: PluginCall) {
        val act = activity ?: return call.reject("sem activity")
        act.runOnUiThread {
            try {
                if (!fixada()) act.startLockTask()
                call.resolve(resultado())
            } catch (e: Exception) {
                call.reject("não foi possível fixar a tela", e)
            }
        }
    }

    @PluginMethod
    fun soltar(call: PluginCall) {
        val act = activity ?: return call.reject("sem activity")
        act.runOnUiThread {
            try {
                if (fixada()) act.stopLockTask()
                call.resolve(resultado())
            } catch (e: Exception) {
                call.reject("não foi possível soltar a tela", e)
            }
        }
    }

    @PluginMethod
    fun estado(call: PluginCall) = call.resolve(resultado())

    private fun fixada(): Boolean {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
        } else {
            @Suppress("DEPRECATION") am.isInLockTaskMode
        }
    }

    private fun resultado() = JSObject().put("fixada", fixada())
}
