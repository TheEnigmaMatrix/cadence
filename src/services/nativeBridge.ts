/**
 * Platform abstraction preparing Cadence for native Android (Capacitor) packaging.
 * On web, notifications/alarms use Web Audio + Browser Notification API.
 * Inside the Android APK, this bridge connects to AlarmManager & AppWidgetProvider.
 */
export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } };
  return Boolean(win.Capacitor?.isNativePlatform?.() && win.Capacitor?.getPlatform?.() === 'android');
}

export function getRuntimeCapabilities() {
  return {
    nativeAndroid: isNativeAndroid(),
    offlinePwa: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    notifications: typeof Notification !== 'undefined',
  };
}
