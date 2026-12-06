package app.sintonizaplay;

import android.os.Bundle;
import app.sintonizaplay.plugins.TravaTelaPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins locais (app.sintonizaplay.plugins) antes do super.onCreate.
        registerPlugin(TravaTelaPlugin.class); // trava infantil: startLockTask/stopLockTask
        super.onCreate(savedInstanceState);
    }
}
