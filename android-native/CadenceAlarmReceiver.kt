package com.cadence.planner

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * Doze-proof system AlarmManager receiver & full-screen urgent alarm alert.
 * Triggered by exact AlarmClock schedules synchronized from MainActivityBridge.
 */
class CadenceAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val title = intent.getStringExtra("title") ?: "Cadence Task"
        val isHard = intent.getBooleanExtra("isHard", false)
        val alarmId = intent.getStringExtra("alarmId") ?: "cadence-alarm"

        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val wakeLock = pm.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
            "cadence:AlarmWakeLock"
        )
        wakeLock.acquire(10_000L)

        ensureChannel(context)

        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("cadence_action", "alarm-fired")
            putExtra("alarmId", alarmId)
        }
        val fullScreenPending = PendingIntent.getActivity(
            context,
            alarmId.hashCode(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(if (isHard) "HARD ALARM · $title" else "Cadence · $title")
            .setContentText("Tap to open Cadence")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(fullScreenPending, true)
            .setAutoCancel(true)
            .build()

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(alarmId.hashCode(), notification)
    }

    companion object {
        const val CHANNEL_ID = "cadence_alarms_v1"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (nm.getNotificationChannel(CHANNEL_ID) != null) return
                val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Cadence Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Doze-proof pre-deadline and Hard Alarm alerts"
                    setSound(soundUri, attrs)
                    enableVibration(true)
                }
                nm.createNotificationChannel(channel)
            }
        }

        fun scheduleExactAlarm(
            context: Context,
            alarmId: String,
            title: String,
            triggerAtMs: Long,
            isHard: Boolean
        ) {
            if (triggerAtMs <= System.currentTimeMillis()) return
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, CadenceAlarmReceiver::class.java).apply {
                putExtra("alarmId", alarmId)
                putExtra("title", title)
                putExtra("isHard", isHard)
            }
            val pending = PendingIntent.getBroadcast(
                context,
                alarmId.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val showIntent = PendingIntent.getActivity(
                context,
                0,
                context.packageManager.getLaunchIntentForPackage(context.packageName),
                PendingIntent.FLAG_IMMUTABLE
            )
            val info = AlarmManager.AlarmClockInfo(triggerAtMs, showIntent)
            am.setAlarmClock(info, pending)
        }
    }
}
