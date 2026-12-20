import { format } from 'date-fns';
import { AppSettings, QuickAlarmItem, TaskItem } from '../types';
import { occursOnDate, projectTaskToDate } from '../utils/recurrence';
import { getUpcomingAlarmSummary } from './alarms';

export const ANDROID_WIDGET_SNAPSHOT_KEY = 'cadence_android_widget_snapshot_v1';
export const ANDROID_ALARM_SNAPSHOT_KEY = 'cadence_android_alarms_v1';

export interface AndroidAlarmPermissionStatus {
  notifications: boolean;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
  fullScreenLock: boolean;
}

interface CadenceAndroidNativeBridge {
  updateWidgetPayload?: (json: string) => void;
  scheduleNativeAlarms?: (json: string) => void;
  cancelNativeAlarm?: (alarmId: string) => void;
  consumePendingAction?: () => string | null;
  openAlarmOptimizationSettings?: () => boolean;
  getAlarmPermissionStatus?: () => string;
  requestNotificationsPermission?: () => boolean;
  openExactAlarmPermission?: () => boolean;
  requestBatteryUnrestricted?: () => boolean;
  openFullScreenDisplayPermission?: () => boolean;
}

interface CadenceDesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  wakeAlarm?: (title: string, isHard: boolean) => void;
}

interface CadenceIosWebkitHandlers {
  cadenceIos?: {
    postMessage: (msg: Record<string, unknown>) => void;
  };
}

export type ClientPlatformKind =
  | 'android_native'
  | 'ios_native'
  | 'ios_pwa'
  | 'ios_safari'
  | 'desktop_mac'
  | 'desktop_win'
  | 'desktop_linux'
  | 'web';

declare global {
  interface Window {
    CadenceAndroid?: CadenceAndroidNativeBridge;
    CadenceDesktop?: CadenceDesktopBridge;
    webkit?: { messageHandlers?: CadenceIosWebkitHandlers };
    __cadenceIosPermsGranted?: boolean;
    __onCadenceIosPerms?: (granted: boolean) => void;
  }
}

export function isNativeAndroidRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceAndroid);
}

export function isNativeIosRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.webkit?.messageHandlers?.cadenceIos);
}

export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceDesktop?.isDesktop);
}

export function detectClientPlatform(): ClientPlatformKind {
  if (isNativeAndroidRuntime()) return 'android_native';
  if (isNativeIosRuntime()) return 'ios_native';
  if (isDesktopRuntime()) {
    const p = window.CadenceDesktop?.platform;
    if (p === 'darwin') return 'desktop_mac';
    if (p === 'win32') return 'desktop_win';
    return 'desktop_linux';
  }
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || '';
    const isAppleMobile = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isAppleMobile) {
      const standalone =
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        window.matchMedia?.('(display-mode: standalone)')?.matches === true;
      return standalone ? 'ios_pwa' : 'ios_safari';
    }
  }
  return 'web';
}

export function requestIosNativeNotifications(): void {
  try {
    window.webkit?.messageHandlers?.cadenceIos?.postMessage({ action: 'requestPermissions' });
  } catch {
    // ignore
  }
}

export function refreshIosNativePermissions(): void {
  try {
    window.webkit?.messageHandlers?.cadenceIos?.postMessage({ action: 'checkPermissions' });
  } catch {
    // ignore
  }
}

export function wakeDesktopForAlarm(title: string, isHard: boolean): void {
  try {
    window.CadenceDesktop?.wakeAlarm?.(title, isHard);
  } catch {
    // ignore
  }
}

export function getAndroidAlarmPermissions(): AndroidAlarmPermissionStatus {
  const fallback: AndroidAlarmPermissionStatus = {
    notifications: true,
    exactAlarms: true,
    batteryUnrestricted: true,
    fullScreenLock: true,
  };
  if (typeof window === 'undefined' || !window.CadenceAndroid?.getAlarmPermissionStatus) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(window.CadenceAndroid.getAlarmPermissionStatus()) as Partial<AndroidAlarmPermissionStatus>;
    return {
      notifications: Boolean(parsed.notifications),
      exactAlarms: Boolean(parsed.exactAlarms),
      batteryUnrestricted: Boolean(parsed.batteryUnrestricted),
      fullScreenLock: Boolean(parsed.fullScreenLock),
    };
  } catch {
    return fallback;
  }
}

export function requestAndroidNotifications(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceAndroid?.requestNotificationsPermission?.());
}

export function openAndroidExactAlarms(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceAndroid?.openExactAlarmPermission?.());
}

export function requestAndroidBatteryUnrestricted(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceAndroid?.requestBatteryUnrestricted?.());
}

export function openAndroidFullScreenDisplay(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceAndroid?.openFullScreenDisplayPermission?.());
}

export function openAndroidAlarmSettings(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.CadenceAndroid?.openAlarmOptimizationSettings?.());
}

export function buildWidgetSnapshotPayload(tasks: TaskItem[], settings: AppSettings, now = new Date()) {
  const todayTasks = tasks
    .filter((t) => occursOnDate(t, now))
    .map((t) => projectTaskToDate(t, now))
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

  const upcoming = todayTasks
    .filter((t) => !t.completed)
    .slice(0, 5)
    .map((t) => ({
      id: t.id,
      title: t.title,
      emoji: t.emoji || '',
      time: format(new Date(t.startIso), 'HH:mm'),
      category: t.category,
      isFixed: Boolean(t.isFixed),
    }));

  const doneCount = todayTasks.filter((t) => t.completed).length;

  return {
    dateLabel: format(now, 'EEE, MMM d'),
    completedCount: doneCount,
    totalCount: todayTasks.length,
    theme: {
      preset: settings.themePreset,
      canvas: settings.customTheme.canvas,
      surface: settings.customTheme.surface,
      accent: settings.customTheme.accent,
      text: settings.customTheme.text,
      hasWallpaper: Boolean(settings.customTheme.backgroundImage),
    },
    items: upcoming,
    updatedAtIso: now.toISOString(),
  };
}

export function syncAndroidWidgetState(tasks: TaskItem[], settings: AppSettings, now = new Date()): void {
  const payload = buildWidgetSnapshotPayload(tasks, settings, now);
  const serialized = JSON.stringify(payload);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ANDROID_WIDGET_SNAPSHOT_KEY, serialized);
    }
    if (typeof window !== 'undefined') {
      window.CadenceAndroid?.updateWidgetPayload?.(serialized);
    }
  } catch {
    // ignore storage quota errors on snapshots
  }
}

export interface NativeAndroidAlarmPayload {
  id: string;
  taskId: string;
  title: string;
  triggerAtMs: number;
  scheduledForIso: string;
  minutesBefore: number;
  isHard: boolean;
}

export function buildNativeAlarmSchedulePayload(
  tasks: TaskItem[],
  enableHardAlarms: boolean,
  nowMs = Date.now(),
  quickAlarms: QuickAlarmItem[] = []
): NativeAndroidAlarmPayload[] {
  const upcoming = getUpcomingAlarmSummary(tasks, nowMs, enableHardAlarms, 32);
  const items: NativeAndroidAlarmPayload[] = upcoming.map((a) => ({
    id: a.id,
    taskId: a.taskId,
    title: a.title,
    triggerAtMs: a.triggerMs,
    scheduledForIso: a.scheduledForIso,
    minutesBefore: a.minutesBefore ?? 0,
    isHard: a.isHard,
  }));

  // Also include standalone Clock quick alarms across today and tomorrow
  const baseDate = new Date(nowMs);
  for (const qa of quickAlarms) {
    const match = qa.time.match(/^(\d{2}):(\d{2})$/);
    if (!match) continue;
    const hr = parseInt(match[1], 10);
    const min = parseInt(match[2], 10);
    if (hr < 0 || hr > 23 || min < 0 || min > 59) continue;

    for (let offset = 0; offset <= 1; offset++) {
      const target = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offset, hr, min, 0, 0);
      const triggerAtMs = target.getTime();
      if (triggerAtMs <= nowMs) continue;
      const dateKey = format(target, 'yyyy-MM-dd');
      items.push({
        id: `qa::${qa.id}::${dateKey}::${qa.time}`,
        taskId: qa.id,
        title: qa.label || `Alarm (${qa.time})`,
        triggerAtMs,
        scheduledForIso: target.toISOString(),
        minutesBefore: 0,
        isHard: Boolean(enableHardAlarms && (qa.hardAlarm ?? true)),
      });
    }
  }

  items.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
  return items.slice(0, 32);
}

export function syncAndroidNativeAlarms(
  tasks: TaskItem[],
  enableHardAlarms: boolean,
  nowMs = Date.now(),
  quickAlarms: QuickAlarmItem[] = []
): void {
  const payload = buildNativeAlarmSchedulePayload(tasks, enableHardAlarms, nowMs, quickAlarms);
  const serialized = JSON.stringify(payload);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ANDROID_ALARM_SNAPSHOT_KEY, serialized);
    }
    if (typeof window !== 'undefined') {
      window.CadenceAndroid?.scheduleNativeAlarms?.(serialized);
      window.webkit?.messageHandlers?.cadenceIos?.postMessage?.({
        action: 'replaceSchedule',
        alarms: payload,
      });
    }
  } catch {
    // ignore
  }
}

export function consumeAndroidLaunchAction(): 'voice-capture' | 'focus-zen' | null {
  if (typeof window === 'undefined') return null;
  const nativeAction = window.CadenceAndroid?.consumePendingAction?.();
  if (nativeAction === 'voice-capture' || nativeAction === 'focus-zen') return nativeAction;

  const params = new URLSearchParams(window.location.search || '');
  const qAction = params.get('action');
  if (qAction === 'voice-capture' || qAction === 'focus-zen') {
    if (window.history?.replaceState) {
      params.delete('action');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
    return qAction;
  }
  return null;
}
