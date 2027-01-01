package com.loopvora.lplgmagicremotepro;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeWebOSPlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 5101);
            }
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        NativeWebOSPlugin.dispatchAppLifecycle("resume");
    }

    @Override
    public void onPause() {
        NativeWebOSPlugin.dispatchAppLifecycle("pause");
        super.onPause();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (NativeWebOSPlugin.hardwareVolumeKeysEnabled && NativeWebOSPlugin.hasActiveBridge()) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN) {
                if (event.getAction() == KeyEvent.ACTION_DOWN) {
                    NativeWebOSPlugin.dispatchHardwareKey(
                        code == KeyEvent.KEYCODE_VOLUME_UP ? "VOLUME_UP" : "VOLUME_DOWN"
                    );
                }
                return true; // Consume event so phone media volume does not jump
            }
        }
        return super.dispatchKeyEvent(event);
    }
}
