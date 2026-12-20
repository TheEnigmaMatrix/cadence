package com.cadence.planner;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

public class CadenceAlarmService extends Service {
    public static final String CHANNEL_ID = "cadence_alarm_service_v2";
    public static final String ACTION_START = "com.cadence.planner.ACTION_START_ALARM";
    public static final String ACTION_STOP = "com.cadence.planner.ACTION_STOP_ALARM";
    private static final int FOREGROUND_ID = 90421;

    private static volatile boolean activeRinging = false;
    private static volatile String currentAlarmId = "";
    private static volatile String currentTitle = "Cadence Alarm";
    private static volatile boolean currentIsHard = false;

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;

    public static boolean isRinging() {
        return activeRinging;
    }

    public static String getCurrentAlarmId() {
        return currentAlarmId;
    }

    public static String getCurrentTitle() {
        return currentTitle;
    }

    public static boolean isCurrentHard() {
        return currentIsHard;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopAlarmPlayback();
            stopSelf();
            return START_NOT_STICKY;
        }

        String alarmId = intent != null ? intent.getStringExtra("alarmId") : null;
        String title = intent != null ? intent.getStringExtra("title") : null;
        boolean isHard = intent != null && intent.getBooleanExtra("isHard", false);

        if (alarmId == null || alarmId.isEmpty()) alarmId = "cadence-alarm";
        if (title == null || title.isEmpty()) title = "Cadence Alarm";

        currentAlarmId = alarmId;
        currentTitle = title;
        currentIsHard = isHard;
        activeRinging = true;

        acquireWakeLock();
        ensureChannel();

        Intent fullScreenIntent = new Intent(this, CadenceAlarmActivity.class);
        fullScreenIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        fullScreenIntent.putExtra("alarmId", alarmId);
        fullScreenIntent.putExtra("title", title);
        fullScreenIntent.putExtra("isHard", isHard);

        PendingIntent fullScreenPending = PendingIntent.getActivity(
            this,
            alarmId.hashCode(),
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(isHard ? "HARD ALARM (MATH LOCK) · " + title : "Cadence Alarm · " + title)
            .setContentText(isHard ? "Tap to solve the math problem and silence alarm" : "Tap to open Cadence Alarm")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullScreenPending)
            .setFullScreenIntent(fullScreenPending, true)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(FOREGROUND_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(FOREGROUND_ID, notif);
        }

        startAudioAndVibration();

        try {
            startActivity(fullScreenIntent);
        } catch (Exception ignored) {
            // FullScreenIntent notification still surfaces the alarm UI on strict background launch OEMs
        }

        return START_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Cadence Active Alarm",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Continuous lock-screen alarm playback with Math Lock");
            channel.setSound(null, null); // MediaPlayer handles continuous ALARM stream playback
            channel.enableVibration(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(channel);
        }
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && (wakeLock == null || !wakeLock.isHeld())) {
                wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "cadence:ActiveAlarmWakeLock"
                );
                wakeLock.acquire(15 * 60_000L);
            }
        } catch (Exception ignored) {}
    }

    private void startAudioAndVibration() {
        stopAudioAndVibrationOnly();

        Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmUri == null) alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (alarmUri == null) alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);

        if (alarmUri != null) {
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                mp.setDataSource(this, alarmUri);
                mp.setLooping(true);
                mp.setVolume(1.0f, 1.0f);
                mp.prepare();
                mp.start();
                mediaPlayer = mp;
            } catch (Exception ignored) {
                // Retry with system alarm fallback if OEM rejected custom URI
                try {
                    Uri fallback = android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI;
                    if (fallback != null) {
                        MediaPlayer mp = new MediaPlayer();
                        mp.setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        );
                        mp.setDataSource(this, fallback);
                        mp.setLooping(true);
                        mp.prepare();
                        mp.start();
                        mediaPlayer = mp;
                    }
                } catch (Exception ignored2) {}
            }
        }

        try {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[]{0L, 550L, 350L};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    AudioAttributes vibAttrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), vibAttrs);
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) {}
    }

    private void stopAudioAndVibrationOnly() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
            vibrator = null;
        }
    }

    private void stopAlarmPlayback() {
        activeRinging = false;
        stopAudioAndVibrationOnly();
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {}
        wakeLock = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        stopAlarmPlayback();
        super.onDestroy();
    }
}
