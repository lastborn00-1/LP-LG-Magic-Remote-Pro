package com.loopvora.lplgmagicremotepro;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeWebOSPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
