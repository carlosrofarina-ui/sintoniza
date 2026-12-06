package app.sintonizaplay;

import android.os.Bundle;
import app.sintonizaplay.plugins.TravaTelaPlugin;
import app.sintonizaplay.plugins.WidgetPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins locais (app.sintonizaplay.plugins) antes do super.onCreate.
        registerPlugin(TravaTelaPlugin.class); // trava infantil: startLockTask/stopLockTask
        registerPlugin(WidgetPlugin.class); // widget da tela inicial: resumo do canal (SharedPreferences)
        super.onCreate(savedInstanceState);
    }
}
