package com.cadence.planner;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Random;

public class CadenceAlarmActivity extends AppCompatActivity {
    private String alarmId = "cadence-alarm";
    private String alarmTitle = "Cadence Alarm";
    private boolean isHard = false;

    private int mathA = 17;
    private int mathB = 24;
    private int mathExpected = 41;
    private final StringBuilder typedAnswer = new StringBuilder();

    private TextView answerView;
    private TextView errorView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureLockScreenWindow();
        readExtras(getIntent());

        // Prevent hardware Back gesture/button from dismissing a ringing alarm without solving!
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (errorView != null) {
                    errorView.setText(isHard ? "Solve the math problem first!" : "Tap Dismiss to stop the alarm.");
                }
            }
        });

        buildChallenge();
        setContentView(buildContentView());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readExtras(intent);
        typedAnswer.setLength(0);
        buildChallenge();
        setContentView(buildContentView());
    }

    private void configureLockScreenWindow() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) {
                km.requestDismissKeyguard(this, null);
            }
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void readExtras(Intent intent) {
        if (intent != null) {
            String id = intent.getStringExtra("alarmId");
            String t = intent.getStringExtra("title");
            if (id != null && !id.isEmpty()) alarmId = id;
            else if (CadenceAlarmService.isRinging()) alarmId = CadenceAlarmService.getCurrentAlarmId();
            if (t != null && !t.isEmpty()) alarmTitle = t;
            else if (CadenceAlarmService.isRinging()) alarmTitle = CadenceAlarmService.getCurrentTitle();
            isHard = intent.getBooleanExtra("isHard", CadenceAlarmService.isCurrentHard());
        }
    }

    private void buildChallenge() {
        Random rng = new Random();
        mathA = 13 + rng.nextInt(24);
        mathB = 11 + rng.nextInt(19);
        mathExpected = mathA + mathB;
    }

    private int dp(int val) {
        return Math.round(val * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable roundedBg(int fillColor, int radiusDp, int strokeColor, int strokeWidthDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fillColor);
        d.setCornerRadius(dp(radiusDp));
        if (strokeWidthDp > 0) {
            d.setStroke(dp(strokeWidthDp), strokeColor);
        }
        return d;
    }

    private View buildContentView() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(Color.parseColor("#0B0F19"));
        root.setPadding(dp(22), dp(44), dp(22), dp(28));

        // Badge
        TextView badge = new TextView(this);
        badge.setText(isHard ? "HARD ALARM · MATH UNLOCK" : "CADENCE ALARM");
        badge.setTextColor(Color.parseColor(isHard ? "#FF8A65" : "#FFB057"));
        badge.setTextSize(12);
        badge.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        badge.setPadding(dp(14), dp(6), dp(14), dp(6));
        badge.setBackground(roundedBg(Color.parseColor("#2A1815"), 999, Color.parseColor("#D94E28"), 1));
        LinearLayout.LayoutParams badgeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        badgeLp.bottomMargin = dp(18);
        root.addView(badge, badgeLp);

        // Big Clock
        TextView clockView = new TextView(this);
        clockView.setText(new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date()));
        clockView.setTextColor(Color.parseColor("#F6F5F0"));
        clockView.setTextSize(56);
        clockView.setTypeface(Typeface.DEFAULT_BOLD);
        clockView.setGravity(Gravity.CENTER);
        root.addView(clockView);

        // Task/Alarm Title
        TextView titleView = new TextView(this);
        titleView.setText(alarmTitle);
        titleView.setTextColor(Color.parseColor("#EAE6DC"));
        titleView.setTextSize(22);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleLp.topMargin = dp(8);
        titleLp.bottomMargin = dp(18);
        root.addView(titleView, titleLp);

        if (isHard) {
            LinearLayout card = new LinearLayout(this);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setGravity(Gravity.CENTER_HORIZONTAL);
            card.setPadding(dp(18), dp(18), dp(18), dp(18));
            card.setBackground(roundedBg(Color.parseColor("#161B29"), 20, Color.parseColor("#2D354C"), 1));
            LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            cardLp.bottomMargin = dp(16);

            TextView mathLabel = new TextView(this);
            mathLabel.setText("SOLVE TO SILENCE ALARM");
            mathLabel.setTextColor(Color.parseColor("#9BA4BA"));
            mathLabel.setTextSize(11.5f);
            mathLabel.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            card.addView(mathLabel);

            TextView problemView = new TextView(this);
            problemView.setText(mathA + " + " + mathB + " = ?");
            problemView.setTextColor(Color.parseColor("#FFB057"));
            problemView.setTextSize(34);
            problemView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            problemView.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams probLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            probLp.topMargin = dp(6);
            probLp.bottomMargin = dp(12);
            card.addView(problemView, probLp);

            answerView = new TextView(this);
            answerView.setText("?");
            answerView.setTextColor(Color.parseColor("#F6F5F0"));
            answerView.setTextSize(28);
            answerView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            answerView.setGravity(Gravity.CENTER);
            answerView.setPadding(dp(16), dp(12), dp(16), dp(12));
            answerView.setBackground(roundedBg(Color.parseColor("#0D111B"), 14, Color.parseColor("#D94E28"), 1));
            LinearLayout.LayoutParams ansLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            card.addView(answerView, ansLp);

            errorView = new TextView(this);
            errorView.setText("");
            errorView.setTextColor(Color.parseColor("#FF7852"));
            errorView.setTextSize(13);
            errorView.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams errLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            errLp.topMargin = dp(8);
            card.addView(errorView, errLp);

            root.addView(card, cardLp);

            // Large numeric keypad (no tiny soft-keyboard struggles when half asleep!)
            GridLayout pad = new GridLayout(this);
            pad.setColumnCount(3);
            pad.setRowCount(4);
            String[] keys = {"1", "2", "3", "4", "5", "6", "7", "8", "9", "CLR", "0", "⌫"};
            for (String key : keys) {
                Button btn = new Button(this);
                btn.setText(key);
                btn.setTextSize(20);
                btn.setTextColor(Color.parseColor("#F6F5F0"));
                btn.setTypeface(Typeface.DEFAULT_BOLD);
                btn.setBackground(roundedBg(Color.parseColor("#1B2233"), 16, Color.parseColor("#2E3750"), 1));
                GridLayout.LayoutParams glp = new GridLayout.LayoutParams();
                glp.width = 0;
                glp.height = dp(58);
                glp.columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f);
                glp.setMargins(dp(5), dp(5), dp(5), dp(5));
                btn.setLayoutParams(glp);
                btn.setOnClickListener(v -> onKeyPress(key));
                pad.addView(btn);
            }
            LinearLayout.LayoutParams padLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            padLp.bottomMargin = dp(16);
            root.addView(pad, padLp);

            Button stopBtn = new Button(this);
            stopBtn.setText("Solve & Stop Alarm");
            stopBtn.setTextSize(17);
            stopBtn.setAllCaps(false);
            stopBtn.setTextColor(Color.WHITE);
            stopBtn.setTypeface(Typeface.DEFAULT_BOLD);
            stopBtn.setBackground(roundedBg(Color.parseColor("#D94E28"), 16, 0, 0));
            LinearLayout.LayoutParams stopLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(56)
            );
            stopBtn.setOnClickListener(v -> verifyAndStop());
            root.addView(stopBtn, stopLp);
        } else {
            errorView = new TextView(this);
            errorView.setText("Alarm is ringing");
            errorView.setTextColor(Color.parseColor("#9BA4BA"));
            errorView.setTextSize(14);
            errorView.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams errLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            errLp.bottomMargin = dp(32);
            root.addView(errorView, errLp);

            Button dismissBtn = new Button(this);
            dismissBtn.setText("Dismiss Alarm");
            dismissBtn.setTextSize(17);
            dismissBtn.setAllCaps(false);
            dismissBtn.setTextColor(Color.WHITE);
            dismissBtn.setTypeface(Typeface.DEFAULT_BOLD);
            dismissBtn.setBackground(roundedBg(Color.parseColor("#D94E28"), 16, 0, 0));
            LinearLayout.LayoutParams disLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(58)
            );
            disLp.bottomMargin = dp(12);
            dismissBtn.setOnClickListener(v -> stopAlarmAndFinish());
            root.addView(dismissBtn, disLp);

            Button snoozeBtn = new Button(this);
            snoozeBtn.setText("Snooze 5 Minutes");
            snoozeBtn.setTextSize(16);
            snoozeBtn.setAllCaps(false);
            snoozeBtn.setTextColor(Color.parseColor("#F6F5F0"));
            snoozeBtn.setBackground(roundedBg(Color.parseColor("#1B2233"), 16, Color.parseColor("#2E3750"), 1));
            LinearLayout.LayoutParams snLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(54)
            );
            snoozeBtn.setOnClickListener(v -> {
                long snoozeAt = System.currentTimeMillis() + 5 * 60_000L;
                CadenceAlarmReceiver.scheduleExactAlarm(
                    this,
                    alarmId + "::snooze",
                    alarmTitle + " (Snoozed)",
                    snoozeAt,
                    false
                );
                stopAlarmAndFinish();
            });
            root.addView(snoozeBtn, snLp);
        }

        return root;
    }

    private void onKeyPress(String key) {
        if ("CLR".equals(key)) {
            typedAnswer.setLength(0);
        } else if ("⌫".equals(key)) {
            if (typedAnswer.length() > 0) typedAnswer.deleteCharAt(typedAnswer.length() - 1);
        } else if (typedAnswer.length() < 4) {
            typedAnswer.append(key);
        }
        answerView.setText(typedAnswer.length() == 0 ? "?" : typedAnswer.toString());
        if (errorView != null) errorView.setText("");
    }

    private void verifyAndStop() {
        String raw = typedAnswer.toString().trim();
        if (raw.isEmpty()) {
            errorView.setText("Enter your answer above first.");
            return;
        }
        try {
            int val = Integer.parseInt(raw);
            if (val == mathExpected) {
                stopAlarmAndFinish();
            } else {
                typedAnswer.setLength(0);
                answerView.setText("?");
                errorView.setText("Wrong! Solve " + mathA + " + " + mathB + " = ? to turn off.");
            }
        } catch (NumberFormatException e) {
            typedAnswer.setLength(0);
            answerView.setText("?");
            errorView.setText("Enter a valid number.");
        }
    }

    private void stopAlarmAndFinish() {
        Intent stopIntent = new Intent(this, CadenceAlarmService.class);
        stopIntent.setAction(CadenceAlarmService.ACTION_STOP);
        startService(stopIntent);
        finish();
    }
}
