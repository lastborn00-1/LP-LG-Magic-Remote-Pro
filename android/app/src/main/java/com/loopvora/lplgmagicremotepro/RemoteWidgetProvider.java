package com.loopvora.lplgmagicremotepro;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

public class RemoteWidgetProvider extends AppWidgetProvider {
    private static PendingIntent cmdIntent(Context context, String cmd, int reqCode) {
        Intent i = new Intent(context, RemoteActionReceiver.class);
        i.setAction(RemoteActionReceiver.ACTION_REMOTE);
        i.putExtra(RemoteActionReceiver.EXTRA_CMD, cmd);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, reqCode, i, flags);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        Intent launch = new Intent(context, MainActivity.class);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPi = PendingIntent.getActivity(context, 90, launch, openFlags);

        for (int id : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_remote);
            views.setOnClickPendingIntent(R.id.widget_power, cmdIntent(context, "power", 101));
            views.setOnClickPendingIntent(R.id.widget_mute, cmdIntent(context, "mute", 102));
            views.setOnClickPendingIntent(R.id.widget_vol_down, cmdIntent(context, "vol_down", 103));
            views.setOnClickPendingIntent(R.id.widget_vol_up, cmdIntent(context, "vol_up", 104));
            views.setOnClickPendingIntent(R.id.widget_open, openPi);
            manager.updateAppWidget(id, views);
        }
    }
}
