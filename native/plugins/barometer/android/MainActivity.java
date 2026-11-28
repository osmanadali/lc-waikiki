// Reyon Bul — android/app/src/main/java/app/reyonbul/lcy2/MainActivity.java yerine
// (cap add android'in ürettiği dosyanın üzerine yazın; paket adı appId ile aynı olmalı)
package app.reyonbul.lcy2;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Yerel eklentiler super.onCreate'ten ÖNCE kaydedilmeli
        registerPlugin(BarometerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
