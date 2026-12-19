package com.cadence.planner

import android.content.Context
import android.webkit.JavascriptInterface
import org.json.JSONArray

/**
 * Exposes window.CadenceAndroid inside the Capacitor WebView so TypeScript can
 * push live themed widget updates, schedule Doze-proof alarms, and read Quick-Tile launch actions.
 */
class MainActivityBridge(
    private val context: Context,
    private val pendingActionProvider: () -> String?
) {
    @JavascriptInterface
    fun updateWidgetPayload(json: String) {
        CadenceWidgetProvider.saveAndRefresh(context, json)
    }

    @JavascriptInterface
    fun scheduleNativeAlarms(json: String) {
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val item = arr.getJSONObject(i)
                CadenceAlarmReceiver.scheduleExactAlarm(
                    context = context,
                    alarmId = item.getString("id"),
                    title = item.getString("title"),
                    triggerAtMs = item.getLong("triggerAtMs"),
                    isHard = item.optBoolean("isHard", false)
                )
            }
        } catch (_: Exception) {
            // ignore malformed JSON
        }
    }

    @JavascriptInterface
    fun consumePendingAction(): String? {
        return pendingActionProvider()
    }
}
