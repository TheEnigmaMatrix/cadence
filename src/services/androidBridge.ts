import { format } from 'date-fns';
import { AppSettings, TaskItem } from '../types';
import { occursOnDate, projectTaskToDate } from '../utils/recurrence';
import { getUpcomingAlarmSummary } from './alarms';

export const ANDROID_WIDGET_SNAPSHOT_KEY = 'cadence_android_widget_snapshot_v1';
export const ANDROID_ALARM_SNAPSHOT_KEY = 'cadence_android_alarms_v1';

interface CadenceAndroidNativeBridge {
  updateWidgetPayload?: (json: string) => void;
  scheduleNativeAlarms?: (json: string) => void;
  cancelNativeAlarm?: (alarmId: string) => void;
  consumePendingAction?: () => string | null;
  openAlarmOptimizationSettings?: () => boolean;
}

declare global {
  interface Window {
    CadenceAndroid?: CadenceAndroidNativeBridge;
  }
}

export function isNativeAndroidRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CadenceAndroid);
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

export function syncAndroidNativeAlarms(
  tasks: TaskItem[],
  enableHardAlarms: boolean,
  nowMs = Date.now()
): void {
  const upcoming = getUpcomingAlarmSummary(tasks, nowMs, enableHardAlarms, 12);
  const payload = upcoming.map((a) => ({
    id: a.id,
    taskId: a.taskId,
    title: a.title,
    triggerAtMs: a.triggerMs,
    scheduledForIso: a.scheduledForIso,
    minutesBefore: a.minutesBefore ?? 0,
    isHard: a.isHard,
  }));
  const serialized = JSON.stringify(payload);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ANDROID_ALARM_SNAPSHOT_KEY, serialized);
    }
    if (typeof window !== 'undefined') {
      window.CadenceAndroid?.scheduleNativeAlarms?.(serialized);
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
