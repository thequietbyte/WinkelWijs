package be.winkelwijs.app;

import android.os.Bundle;
import android.os.Environment;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PromoWachtPlugin.class);
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) ruimFotosOp();
    }

    /** De camera zet foto's van bonnen in de map van de app. Na het lezen zijn ze niet meer nodig. */
    private void ruimFotosOp() {
        File map = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] fotos = map == null ? null : map.listFiles();
        if (fotos == null) return;
        for (File foto : fotos) foto.delete();
    }
}
