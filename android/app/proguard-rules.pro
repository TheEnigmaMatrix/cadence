# Keep Capacitor core runtime annotations & plugins under R8 full mode
-keep @interface com.getcapacitor.** { *; }
-keep class com.getcapacitor.** { *; }

# Keep WebView @JavascriptInterface bridge methods intact
-keepclassmembers class com.cadence.planner.MainActivityBridge {
    public *;
}

# Keep Manifest-registered Android components
-keep public class com.cadence.planner.CadenceAlarmReceiver
-keep public class com.cadence.planner.CadenceQuickTileService
-keep public class com.cadence.planner.CadenceWidgetProvider
