package com.cadence.planner;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

public class CadenceAlarmReceiver extends BroadcastReceiver {
    private static final String PREFS_NAME = "cadence_native_alarms_v2";
    private static final String KEY_SCHEDULED_JSON = "scheduled_json";

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra("title");
        if (title == null || title.isEmpty()) title = "Cadence Alarm";
        boolean isHard = intent.getBooleanExtra("isHard", false);
        String alarmId = intent.getStringExtra("alarmId");
        if (alarmId == null || alarmId.isEmpty()) alarmId = "cadence-alarm";

        // 1. Start persistent looping Alarm Foreground Service (never silences itself!)
        Intent serviceIntent = new Intent(context, CadenceAlarmService.class);
        serviceIntent.setAction(CadenceAlarmService.ACTION_START);
        serviceIntent.putExtra("alarmId", alarmId);
        serviceIntent.putExtra("title", title);
        serviceIntent.putExtra("isHard", isHard);
        ContextCompat.startForegroundService(context, serviceIntent);

        // 2. Also surface lock-screen Alarm Activity immediately
        Intent activityIntent = new Intent(context, CadenceAlarmActivity.class);
        activityIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        activityIntent.putExtra("alarmId", alarmId);
        activityIntent.putExtra("title", title);
        activityIntent.putExtra("isHard", isHard);
        try {
            context.startActivity(activityIntent);
        } catch (Exception ignored) {
            // Foreground Service FullScreenIntent also handles strict OEM background policies
        }
    }

    public static void cancelAllScheduled(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String prevJson = prefs.getString(KEY_SCHEDULED_JSON, null);
        if (prevJson == null) return;

        try {
            JSONArray arr = new JSONArray(prevJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                String alarmId = item.optString("id", "");
                if (alarmId.isEmpty()) continue;
                Intent intent = new Intent(context, CadenceAlarmReceiver.class);
                PendingIntent pending = PendingIntent.getBroadcast(
                    context,
                    alarmId.hashCode(),
                    intent,
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                );
                if (pending != null) {
                    am.cancel(pending);
                    pending.cancel();
                }
            }
        } catch (Exception ignored) {}
    }

    public static void replaceSchedule(Context context, String rawArrayJson) {
        cancelAllScheduled(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_SCHEDULED_JSON, rawArrayJson).apply();
        scheduleFromStoredJson(context, rawArrayJson);
    }

    public static void restoreAfterBoot(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SCHEDULED_JSON, null);
        if (raw != null && !raw.isEmpty()) {
            scheduleFromStoredJson(context, raw);
        }
    }

    private static void scheduleFromStoredJson(Context context, String raw) {
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                scheduleExactAlarm(
                    context,
                    item.getString("id"),
                    item.getString("title"),
                    item.getLong("triggerAtMs"),
                    item.optBoolean("isHard", false)
                );
            }
        } catch (Exception ignored) {}
    }

    public static void scheduleExactAlarm(
        Context context,
        String alarmId,
        String title,
        long triggerAtMs,
        boolean isHard
    ) {
        if (triggerAtMs <= System.currentTimeMillis()) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(context, CadenceAlarmReceiver.class);
        intent.putExtra("alarmId", alarmId);
        intent.putExtra("title", title);
        intent.putExtra("isHard", isHard);

        PendingIntent pending = PendingIntent.getBroadcast(
            context,
            alarmId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent show = new Intent(context, CadenceAlarmActivity.class);
        PendingIntent showIntent = PendingIntent.getActivity(
            context,
            0,
            show,
            PendingIntent.FLAG_IMMUTABLE
        );

        try {
            AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showIntent);
            am.setAlarmClock(info, pending);
        } catch (SecurityException ignored) {
            // Exact alarm permission not granted yet on Android 12+
        }
    }
}
