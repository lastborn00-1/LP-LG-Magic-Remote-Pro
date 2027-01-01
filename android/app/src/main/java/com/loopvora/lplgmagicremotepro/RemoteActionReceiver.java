package com.loopvora.lplgmagicremotepro;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.concurrent.Executors;

public class RemoteActionReceiver extends BroadcastReceiver {
    public static final String ACTION_REMOTE = "com.loopvora.lplgmagicremotepro.ACTION_REMOTE";
    public static final String EXTRA_CMD = "cmd";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_REMOTE.equals(intent.getAction())) return;
        String cmd = intent.getStringExtra(EXTRA_CMD);
        if (cmd == null) return;

        boolean handled = NativeWebOSPlugin.dispatchRemoteAction(cmd);
        if (handled) return;

        // If app JS layer is closed and user tapped Power, send Wake-on-LAN directly
        if ("power".equals(cmd)) {
            SharedPreferences prefs = context.getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE);
            String mac = prefs.getString("mac", null);
            String host = prefs.getString("host", null);
            if (mac != null && !mac.isEmpty()) {
                Executors.newSingleThreadExecutor().execute(() -> {
                    try {
                        NativeWebOSPlugin.blastWakeOnLan(context, mac, host, "255.255.255.255");
                    } catch (Exception ignored) {}
                });
                return;
            }
        }

        // Otherwise bring the remote app to the front so it reconnects
        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        context.startActivity(launch);
    }
}
