package app.sintonizaplay.plugins;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import app.sintonizaplay.widget.AgoraWidget;
import app.sintonizaplay.widget.Resumo;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ponte do WebView para o widget "Agora no Sintoniza": guarda o resumo (JSON pequeno) em SharedPreferences
 * e redesenha os widgets. JS: Capacitor.Plugins.Widget.salvar({ resumo }) / .estado() / .fixar() — js/nativo/widget.js.
 */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    private static final int MAX_BYTES = 16_000;

    @PluginMethod
    public void salvar(PluginCall call) {
        String json = call.getString("resumo");
        if (json == null || json.length() > MAX_BYTES || AgoraWidget.analisar(json) == null) { call.reject("resumo inválido"); return; }
        Context ctx = getContext();
        ctx.getSharedPreferences(AgoraWidget.PREFS, Context.MODE_PRIVATE).edit().putString(AgoraWidget.CHAVE, json).apply();
        AgoraWidget.atualizarTodos(ctx);
        call.resolve(estadoAtual());
    }

    /** Diagnóstico (smoke): canal gravado, link e quantos widgets estão na tela inicial. */
    @PluginMethod
    public void estado(PluginCall call) { call.resolve(estadoAtual()); }

    /** Pede ao launcher para colocar o widget na tela inicial (Android 8+; o usuário confirma). */
    @PluginMethod
    public void fixar(PluginCall call) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(getContext());
        boolean ok = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr.isRequestPinAppWidgetSupported()
            && mgr.requestPinAppWidget(new ComponentName(getContext(), AgoraWidget.class), null, null);
        JSObject r = new JSObject();
        r.put("pedido", ok);
        call.resolve(r);
    }

    private JSObject estadoAtual() {
        Context ctx = getContext();
        Resumo r = AgoraWidget.ler(ctx);
        long agora = System.currentTimeMillis();
        JSObject o = new JSObject();
        o.put("widgets", AppWidgetManager.getInstance(ctx).getAppWidgetIds(new ComponentName(ctx, AgoraWidget.class)).length);
        if (r != null) {
            o.put("canal", r.canalId);
            o.put("numero", r.numero);
            o.put("link", r.linkSeguro());
            Resumo.Programa p = r.atual(agora);
            o.put("agora", p == null ? null : p.titulo);
            o.put("proximaTroca", r.proximaTroca(agora));
        }
        return o;
    }
}
