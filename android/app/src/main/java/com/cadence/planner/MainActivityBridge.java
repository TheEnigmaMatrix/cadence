package com.cadence.planner;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivityBridge {
    public interface PendingActionProvider {
        String consume();
    }

    private final Context context;
    private final PendingActionProvider actionProvider;

    public MainActivityBridge(Context context, PendingActionProvider actionProvider) {
        this.context = context;
        this.actionProvider = actionProvider;
    }

    @JavascriptInterface
    public void updateWidgetPayload(String json) {
        CadenceWidgetProvider.saveAndRefresh(context, json);
    }

    @JavascriptInterface
    public void scheduleNativeAlarms(String json) {
        try {
            JSONArray arr = new JSONArray(json);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                CadenceAlarmReceiver.scheduleExactAlarm(
                    context,
                    item.getString("id"),
                    item.getString("title"),
                    item.getLong("triggerAtMs"),
                    item.optBoolean("isHard", false)
                );
            }
        } catch (Exception ignored) {
            // ignore malformed payload
        }
    }

    @JavascriptInterface
    public String consumePendingAction() {
        return actionProvider.consume();
    }

    @JavascriptInterface
    public boolean openAlarmOptimizationSettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
                if (am != null && !am.canScheduleExactAlarms()) {
                    Intent exactIntent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                    exactIntent.setData(Uri.parse("package:" + context.getPackageName()));
                    exactIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(exactIntent);
                    return true;
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(context.getPackageName())) {
                    Intent battIntent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    battIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(battIntent);
                    return true;
                }
            }
            Intent appIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            appIntent.setData(Uri.parse("package:" + context.getPackageName()));
            appIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(appIntent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }
}
