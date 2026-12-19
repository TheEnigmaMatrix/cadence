package com.cadence.planner

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.graphics.Color
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * Theme-matched Home Screen Widget displaying Today's next tasks & active theme palette.
 */
class CadenceWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        updateAllWidgets(context, appWidgetManager, appWidgetIds)
    }

    companion object {
        private const val PREFS = "cadence_bridge_prefs"
        private const val KEY_WIDGET = "widget_payload_json"

        fun saveAndRefresh(context: Context, payloadJson: String) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_WIDGET, payloadJson)
                .apply()
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, CadenceWidgetProvider::class.java))
            updateAllWidgets(context, mgr, ids)
        }

        private fun parseSafeColor(hex: String, fallback: Int): Int {
            return try { Color.parseColor(hex) } catch (_: Exception) { fallback }
        }

        private fun updateAllWidgets(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray
        ) {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_WIDGET, null)
            val obj = if (raw != null) try { JSONObject(raw) } catch (_: Exception) { null } else null

            val dateLabel = obj?.optString("dateLabel", "Today") ?: "Today"
            val done = obj?.optInt("completedCount", 0) ?: 0
            val total = obj?.optInt("totalCount", 0) ?: 0
            val theme = obj?.optJSONObject("theme")
            val bgColor = parseSafeColor(theme?.optString("surface", "#FFFFFF") ?: "#FFFFFF", Color.WHITE)
            val textColor = parseSafeColor(theme?.optString("text", "#1A1918") ?: "#1A1918", Color.BLACK)
            val accentColor = parseSafeColor(theme?.optString("accent", "#D94E28") ?: "#D94E28", Color.RED)

            val itemsArr = obj?.optJSONArray("items")
            val lines = StringBuilder()
            if (itemsArr != null && itemsArr.length() > 0) {
                val count = minOf(4, itemsArr.length())
                for (i in 0 until count) {
                    val item = itemsArr.getJSONObject(i)
                    val emoji = item.optString("emoji", "")
                    lines.append("${item.optString("time")}  $emoji ${item.optString("title")}\n")
                }
            } else {
                lines.append("All caught up! Tap + Speak to add a task.")
            }

            val voiceIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
                putExtra("cadence_action", "voice-capture")
            }
            val voicePending = PendingIntent.getActivity(
                context,
                202,
                voiceIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            for (id in appWidgetIds) {
                val views = RemoteViews(context.packageName, R.layout.cadence_widget_layout)
                views.setInt(R.id.widget_root, "setBackgroundColor", bgColor)
                views.setTextViewText(R.id.widget_date, "$dateLabel · $done/$total done")
                views.setTextColor(R.id.widget_date, accentColor)
                views.setTextViewText(R.id.widget_tasks, lines.toString().trim())
                views.setTextColor(R.id.widget_tasks, textColor)
                views.setOnClickPendingIntent(R.id.widget_mic_btn, voicePending)
                appWidgetManager.updateAppWidget(id, views)
            }
        }
    }
}
