package app.sintonizaplay;

import android.app.UiModeManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.WebView;
import app.sintonizaplay.plugins.TravaTelaPlugin;
import app.sintonizaplay.plugins.WidgetPlugin;
import app.sintonizaplay.widget.AgoraWidget;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins locais (app.sintonizaplay.plugins) antes do super.onCreate.
        registerPlugin(TravaTelaPlugin.class); // trava infantil: startLockTask/stopLockTask
        registerPlugin(WidgetPlugin.class); // widget da tela inicial: resumo do canal (SharedPreferences)
        super.onCreate(savedInstanceState);
        // Depois do Capacitor (que aplica o capacitor.config.json): no release publicado, sem chrome://inspect.
        WebView.setWebContentsDebuggingEnabled(BuildConfig.WEBVIEW_DEPURAVEL);
        ajustarWidget();
    }

    /** Android TV não tem widgets na tela inicial: desliga o provider lá (e só lá). Idempotente; não mata o app. */
    private void ajustarWidget() {
        try {
            boolean tv = ehTv(this);
            int alvo = tv ? PackageManager.COMPONENT_ENABLED_STATE_DISABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
            ComponentName c = new ComponentName(this, AgoraWidget.class);
            PackageManager pm = getPackageManager();
            if (pm.getComponentEnabledSetting(c) != alvo) {
                pm.setComponentEnabledSetting(c, alvo, PackageManager.DONT_KILL_APP);
            }
        } catch (RuntimeException e) {
            // nunca impede o app de abrir por causa do widget
        }
    }

    static boolean ehTv(Context ctx) {
        UiModeManager ui = (UiModeManager) ctx.getSystemService(Context.UI_MODE_SERVICE);
        if (ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) return true;
        PackageManager pm = ctx.getPackageManager();
        return pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) || pm.hasSystemFeature("android.software.leanback_only");
    }
}
