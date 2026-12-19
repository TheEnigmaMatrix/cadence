package com.cadence.planner;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class CadenceWidgetProvider extends AppWidgetProvider {
    private static final String PREFS = "cadence_bridge_prefs";
    private static final String KEY_WIDGET = "widget_payload_json";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAllWidgets(context, appWidgetManager, appWidgetIds);
    }

    public static void saveAndRefresh(Context context, String payloadJson) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_WIDGET, payloadJson)
            .apply();
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, CadenceWidgetProvider.class));
        updateAllWidgets(context, mgr, ids);
    }

    private static int parseSafeColor(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private static void updateAllWidgets(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        String raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_WIDGET, null);
        JSONObject obj = null;
        if (raw != null) {
            try {
                obj = new JSONObject(raw);
            } catch (Exception ignored) {
                obj = null;
            }
        }

        String dateLabel = obj != null ? obj.optString("dateLabel", "Today") : "Today";
        int done = obj != null ? obj.optInt("completedCount", 0) : 0;
        int total = obj != null ? obj.optInt("totalCount", 0) : 0;
        JSONObject theme = obj != null ? obj.optJSONObject("theme") : null;
        int bgColor = parseSafeColor(theme != null ? theme.optString("surface", "#FFFFFF") : "#FFFFFF", Color.WHITE);
        int textColor = parseSafeColor(theme != null ? theme.optString("text", "#1A1918") : "#1A1918", Color.BLACK);
        int accentColor = parseSafeColor(theme != null ? theme.optString("accent", "#D94E28") : "#D94E28", Color.RED);

        JSONArray itemsArr = obj != null ? obj.optJSONArray("items") : null;
        StringBuilder lines = new StringBuilder();
        if (itemsArr != null && itemsArr.length() > 0) {
            int count = Math.min(4, itemsArr.length());
            for (int i = 0; i < count; i++) {
                JSONObject item = itemsArr.optJSONObject(i);
                if (item == null) continue;
                String emoji = item.optString("emoji", "");
                lines.append(item.optString("time", "")).append("  ");
                if (!emoji.isEmpty()) lines.append(emoji).append(" ");
                lines.append(item.optString("title", "")).append("\n");
            }
        } else {
            lines.append("All caught up! Tap Speak to add a task.");
        }

        Intent voiceIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (voiceIntent != null) {
            voiceIntent.putExtra("cadence_action", "voice-capture");
        }
        PendingIntent voicePending = PendingIntent.getActivity(
            context,
            202,
            voiceIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        for (int id : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.cadence_widget_layout);
            views.setInt(R.id.widget_root, "setBackgroundColor", bgColor);
            views.setTextViewText(R.id.widget_date, dateLabel + " · " + done + "/" + total + " done");
            views.setTextColor(R.id.widget_date, accentColor);
            views.setTextViewText(R.id.widget_tasks, lines.toString().trim());
            views.setTextColor(R.id.widget_tasks, textColor);
            views.setOnClickPendingIntent(R.id.widget_mic_btn, voicePending);
            appWidgetManager.updateAppWidget(id, views);
        }
    }
}
