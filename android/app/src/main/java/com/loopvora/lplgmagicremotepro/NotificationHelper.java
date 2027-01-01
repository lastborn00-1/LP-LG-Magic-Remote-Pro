package com.loopvora.lplgmagicremotepro;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;

public final class NotificationHelper {
    public static final String CHANNEL_ID = "lp_lg_remote_mini";
    public static final int NOTIFICATION_ID = 4401;
    public static final String PREFS_NAME = "lp_lg_remote_state";

    private NotificationHelper() {}

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Mini Remote Controls",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Ongoing lock-screen and notification bar remote controls for your LG TV");
            channel.setShowBadge(false);
            nm.createNotificationChannel(channel);
        }
    }

    private static PendingIntent actionIntent(Context context, String cmd, int reqCode) {
        Intent i = new Intent(context, RemoteActionReceiver.class);
        i.setAction(RemoteActionReceiver.ACTION_REMOTE);
        i.putExtra(RemoteActionReceiver.EXTRA_CMD, cmd);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, reqCode, i, flags);
    }

    public static void update(Context context, boolean enabled, String tvName, boolean connected, boolean muted, int volume) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (!enabled) {
            nm.cancel(NOTIFICATION_ID);
            return;
        }
        ensureChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentPi = PendingIntent.getActivity(context, 1, openIntent, openFlags);

        String subtitle = connected
            ? (muted ? "Muted · Tap buttons below" : "Volume " + volume + " · Connected")
            : "Standby · Tap Power to Wake";

        Notification notification = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(tvName != null && !tvName.isEmpty() ? tvName : "LP LG Remote")
            .setContentText(subtitle)
            .setContentIntent(contentPi)
            .setOngoing(connected)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(0, "Play/Pause", actionIntent(context, "play_pause", 10))
            .addAction(0, "Vol −", actionIntent(context, "vol_down", 11))
            .addAction(0, "Vol +", actionIntent(context, "vol_up", 12))
            .addAction(0, muted ? "Unmute" : "Mute", actionIntent(context, "mute", 13))
            .addAction(0, connected ? "Off" : "On", actionIntent(context, "power", 14))
            .build();

        try {
            nm.notify(NOTIFICATION_ID, notification);
        } catch (SecurityException ignored) {
            // Android 13+ notification permission not granted yet
        }
    }
}
