package com.cadence.planner;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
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
        CadenceAlarmReceiver.replaceSchedule(context, json);
    }

    @JavascriptInterface
    public String consumePendingAction() {
        return actionProvider.consume();
    }

    @JavascriptInterface
    public String getAlarmPermissionStatus() {
        boolean notifications = NotificationManagerCompat.from(context).areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifications = notifications && ContextCompat.checkSelfPermission(
                context, Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;
        }

        boolean exactAlarms = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            exactAlarms = am != null && am.canScheduleExactAlarms();
        }

        boolean batteryUnrestricted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            batteryUnrestricted = pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        }

        boolean fullScreenLock = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreenLock = nm != null && nm.canUseFullScreenIntent();
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            // Either Full-Screen Intent OR Draw Over Other Apps keeps lock-screen Math Alarm popping immediately
            fullScreenLock = fullScreenLock || Settings.canDrawOverlays(context);
        }

        try {
            JSONObject obj = new JSONObject();
            obj.put("notifications", notifications);
            obj.put("exactAlarms", exactAlarms);
            obj.put("batteryUnrestricted", batteryUnrestricted);
            obj.put("fullScreenLock", fullScreenLock);
            return obj.toString();
        } catch (Exception e) {
            return "{\"notifications\":true,\"exactAlarms\":true,\"batteryUnrestricted\":true,\"fullScreenLock\":true}";
        }
    }

    @JavascriptInterface
    public boolean requestNotificationsPermission() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && context instanceof Activity) {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(
                        (Activity) context,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        1002
                    );
                    return true;
                }
            }
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean openExactAlarmPermission() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent exactIntent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                exactIntent.setData(Uri.parse("package:" + context.getPackageName()));
                exactIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(exactIntent);
                return true;
            }
            return true;
        } catch (Exception ignored) {
            return openAppDetails();
        }
    }

    @JavascriptInterface
    public boolean requestBatteryUnrestricted() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                // Direct 1-tap system "Allow Cadence to run in background?" popup
                Intent direct = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                direct.setData(Uri.parse("package:" + context.getPackageName()));
                direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(direct);
                return true;
            } catch (Exception ignored) {
                try {
                    Intent list = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(list);
                    return true;
                } catch (Exception ignored2) {
                    return openAppDetails();
                }
            }
        }
        return true;
    }

    @JavascriptInterface
    public boolean openFullScreenDisplayPermission() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null && !nm.canUseFullScreenIntent()) {
                    Intent fsi = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
                    fsi.setData(Uri.parse("package:" + context.getPackageName()));
                    fsi.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(fsi);
                    return true;
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent ov = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
                ov.setData(Uri.parse("package:" + context.getPackageName()));
                ov.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(ov);
                return true;
            }
            return openAppDetails();
        } catch (Exception ignored) {
            return openAppDetails();
        }
    }

    @JavascriptInterface
    public boolean openAlarmOptimizationSettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
                if (am != null && !am.canScheduleExactAlarms()) {
                    return openExactAlarmPermission();
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(context.getPackageName())) {
                    return requestBatteryUnrestricted();
                }
            }
            return openFullScreenDisplayPermission();
        } catch (Exception ignored) {
            return openAppDetails();
        }
    }

    private boolean openAppDetails() {
        try {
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
