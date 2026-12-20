import { addDays, differenceInMinutes, format, isSameDay, setHours, setMinutes, setSeconds, startOfDay, subDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Clock, Heart, Sparkles } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlarmOverlay } from './components/AlarmOverlay';
import { CalendarPanel } from './components/CalendarPanel';
import { EventModal } from './components/EventModal';
import { MorningBrief } from './components/MorningBrief';
import { OverdueRollover } from './components/OverdueRollover';
import { PrepSuggestionsCard } from './components/PrepSuggestionsCard';
import { SpotlightTour } from './components/SpotlightTour';
import { TaskFilterTab, TaskList } from './components/TaskList';
import { ThemeAtmosphere } from './components/ThemeAtmosphere';
import { TopBar } from './components/TopBar';
import { VoiceDock } from './components/VoiceDock';

const AndroidPermissionsModal = lazy(() =>
  import('./components/AndroidPermissionsModal').then((m) => ({ default: m.AndroidPermissionsModal }))
);
const ClockModal = lazy(() => import('./components/ClockModal').then((m) => ({ default: m.ClockModal })));
const CommandPaletteModal = lazy(() => import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })));
const DayTemplateModal = lazy(() => import('./components/DayTemplateModal').then((m) => ({ default: m.DayTemplateModal })));
const FocusZenOverlay = lazy(() => import('./components/FocusZenOverlay').then((m) => ({ default: m.FocusZenOverlay })));
const FreeSlotsModal = lazy(() => import('./components/FreeSlotsModal').then((m) => ({ default: m.FreeSlotsModal })));
const PersonalModal = lazy(() => import('./components/PersonalModal').then((m) => ({ default: m.PersonalModal })));
const SearchModal = lazy(() => import('./components/SearchModal').then((m) => ({ default: m.SearchModal })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const ShareInviteModal = lazy(() => import('./components/ShareInviteModal').then((m) => ({ default: m.ShareInviteModal })));
const TimetableScanModal = lazy(() => import('./components/TimetableScanModal').then((m) => ({ default: m.TimetableScanModal })));
const VoiceTriageModal = lazy(() => import('./components/VoiceTriageModal').then((m) => ({ default: m.VoiceTriageModal })));
const WeeklyPulseModal = lazy(() => import('./components/WeeklyPulseModal').then((m) => ({ default: m.WeeklyPulseModal })));
import { DAY_TEMPLATES } from './data/dayTemplates';
import { getAiMode, hasAiCapability } from './services/aiEndpoint';
import { parseCommandWithAI } from './services/aiParser';
import {
  consumeAndroidLaunchAction,
  getAndroidAlarmPermissions,
  isNativeAndroidRuntime,
  syncAndroidNativeAlarms,
  syncAndroidWidgetState,
  wakeDesktopForAlarm,
} from './services/androidBridge';
import {
  AmbientSoundKind,
  findDueAlarms,
  playAlarmBurst,
  playCompletionTick,
  playUiSound,
  showSystemNotification,
  startAlarmRinging,
  startAmbientFocusSound,
  stopAlarmRinging,
  stopAmbientFocusSound,
  unlockAlarmAudio,
} from './services/alarms';
import {
  isSpeechRecognitionSupported,
  speakText,
  SpeechSessionHandle,
  startBrowserSpeechSession,
  startRecordedSpeechSession,
} from './services/speech';
import {
  applyThemeToDocument,
  DEFAULT_CATEGORY_COLORS,
  isColorDark,
  resolveThemeConfig,
  THEME_PRESETS,
} from './styles/themes';
import { ActiveAlarm, AppSettings, CalendarViewMode, DayTemplate, ParsedTaskDraft, PersonalKind, QuickAlarmItem, TaskItem, VoiceTriageItem } from './types';
import { downloadTextFile, exportTasksToIcs, parseIcsToTasks } from './utils/ics';
import { occursOnDate, projectTaskToDate, toDateKey } from './utils/recurrence';
import { applyRunningLateRipple, computeDayWorkload, findCurrentFreeWindowNudge } from './utils/scheduling';
import { decodeSyncFragment, mergeTaskLists, pullLanSync, pushLanSync } from './utils/sync';
import {
  AUTO_SNAPSHOTS_KEY,
  AutoSnapshotEntry,
  buildVaultPayload,
  CadenceVault,
  exportVaultToFile,
  loadAutoSnapshots,
  sanitizeTaskArray,
  saveAutoSnapshot,
} from './utils/vault';

const SETTINGS_KEY = 'cadence.settings.v1';
const TASKS_KEY = 'cadence.tasks.v1';
const LEGACY_DEMO_TASKS_KEY = 'cadence.demoTasks.v1';
const LAST_BRIEF_KEY = 'cadence.lastBriefDate.v1';
const QUICK_ALARMS_KEY = 'cadence.quickAlarms.v1';
const CUSTOM_TEMPLATES_KEY = 'cadence.customTemplates.v1';
const TOUR_DONE_KEY = 'cadence.tourDone.v1';
const ANDROID_PERMS_DONE_KEY = 'cadence.androidPermsPrompted.v1';

interface PendingSeriesReschedule {
  taskId: string;
  title: string;
  dateKey: string;
  newStartIso: string;
  newEndIso: string;
}

interface PendingPersonalPrompt {
  taskId: string;
  title: string;
  kind: PersonalKind;
  startIso: string;
}

const DEFAULT_DARK_PRESET = THEME_PRESETS.find((p) => p.id === 'starry-night') ?? THEME_PRESETS[0];

const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: import.meta.env.VITE_GEMINI_API_KEY || '',
  defaultReminderMinutes: 15,
  voiceConfirmation: true,
  soundFeedback: true,
  alarmTone: 'chime',
  theme: 'dark',
  themePreset: DEFAULT_DARK_PRESET.id,
  customTheme: { ...DEFAULT_DARK_PRESET.config },
  categoryColors: { ...DEFAULT_CATEGORY_COLORS },
  country: 'IN',
  enableMorningBriefing: true,
  enableSmartPrepSuggestions: true,
  enableSmartScheduler: true,
  enableOverdueRollover: true,
  enableHabitStreaks: true,
  enableHardAlarms: true,
  enableBacklogNudges: true,
  defaultCalendarView: 'month',
  dayStartHour: 8,
  dayEndHour: 22,
  routineProfile: {
    wakeTime: '08:00',
    workStartTime: '09:00',
    workEndTime: '17:00',
    peakStartHour: 9,
    peakEndHour: 12,
    sleepTime: '23:00',
    personalNotes: 'Wake at 8:00, core work 9:00–17:00, prefer light tasks or gym in the evening.',
  },
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      geminiApiKey: parsed.geminiApiKey || DEFAULT_SETTINGS.geminiApiKey,
      customTheme: {
        ...DEFAULT_SETTINGS.customTheme,
        ...(parsed.customTheme || {}),
      },
      categoryColors: {
        ...DEFAULT_SETTINGS.categoryColors,
        ...(parsed.categoryColors || {}),
      },
      routineProfile: {
        ...DEFAULT_SETTINGS.routineProfile,
        ...(parsed.routineProfile || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function hydrateStoredTasks(raw: string | null): TaskItem[] | null {
  if (raw === null) return null;
  try {
    return sanitizeTaskArray(JSON.parse(raw));
  } catch {
    return null;
  }
}

function loadTasks(): TaskItem[] {
  try {
    try {
      localStorage.removeItem(LEGACY_DEMO_TASKS_KEY);
    } catch {
      // ignore
    }
    const raw = localStorage.getItem(TASKS_KEY);
    const hydrated = hydrateStoredTasks(raw);
    if (hydrated !== null) return hydrated;
  } catch {
    // fallback
  }
  return [];
}

function loadQuickAlarms(): QuickAlarmItem[] {
  try {
    const raw = localStorage.getItem(QUICK_ALARMS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function loadCustomTemplates(): DayTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function shouldShowAndroidPermsOnFirstOpen(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location?.protocol) return false;
    if (localStorage.getItem(ANDROID_PERMS_DONE_KEY) === '1') return false;
    if (isNativeAndroidRuntime()) {
      const p = getAndroidAlarmPermissions();
      return !(p.notifications && p.exactAlarms && p.batteryUnrestricted && p.fullScreenLock);
    }
    const notifGranted = 'Notification' in window && Notification.permission === 'granted';
    const audioReady = localStorage.getItem('cadence.audioUnlocked.v1') === '1';
    return !(notifGranted && audioReady);
  } catch {
    return false;
  }
}

function shouldShowTourOnFirstOpen(): boolean {
  try {
    return localStorage.getItem(TOUR_DONE_KEY) !== '1';
  } catch {
    return false;
  }
}

function shouldShowDailyBriefBanner(enabled: boolean): boolean {
  if (!enabled) return false;
  try {
    const todayKey = format(new Date(), 'yyyy-MM-dd');
    return localStorage.getItem(LAST_BRIEF_KEY) !== todayKey;
  } catch {
    return true;
  }
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [tasks, setTasks] = useState<TaskItem[]>(loadTasks);
  const [undoStack, setUndoStack] = useState<TaskItem[][]>([]);
  const [quickAlarms, setQuickAlarms] = useState<QuickAlarmItem[]>(loadQuickAlarms);

  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [calendarView, setCalendarView] = useState<CalendarViewMode>(() => loadSettings().defaultCalendarView);
  const [activeTab, setActiveTab] = useState<TaskFilterTab>('day');
  const [mobilePane, setMobilePane] = useState<'schedule' | 'calendar'>('schedule');
  const [now, setNow] = useState<Date>(() => new Date());

  const [inputValue, setInputValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackText, setFeedbackText] = useState<string | null>(null);
  const [pendingPrepSuggestions, setPendingPrepSuggestions] = useState<ParsedTaskDraft[]>([]);
  const [pendingTriageItems, setPendingTriageItems] = useState<VoiceTriageItem[] | null>(null);
  const [pendingSeriesChoice, setPendingSeriesChoice] = useState<PendingSeriesReschedule | null>(null);
  const [pendingPersonalPrompt, setPendingPersonalPrompt] = useState<PendingPersonalPrompt | null>(null);

  const [briefBannerVisible, setBriefBannerVisible] = useState<boolean>(() =>
    shouldShowDailyBriefBanner(loadSettings().enableMorningBriefing)
  );
  const [briefDetailsOpen, setBriefDetailsOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [sharingTask, setSharingTask] = useState<TaskItem | null>(null);
  const [autoSnapshots, setAutoSnapshots] = useState<AutoSnapshotEntry[]>(loadAutoSnapshots);
  const [clockOpen, setClockOpen] = useState(false);
  const [personalOpen, setPersonalOpen] = useState(false);
  const [freeSlotsOpen, setFreeSlotsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<DayTemplate[]>(loadCustomTemplates);
  const [dismissedNudgeId, setDismissedNudgeId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [androidPermsOpen, setAndroidPermsOpen] = useState<boolean>(shouldShowAndroidPermsOnFirstOpen);
  const [tourOpen, setTourOpen] = useState<boolean>(shouldShowTourOnFirstOpen);
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarm | null>(null);

  // Lifted Pomodoro timer state (persists across modal open/close)
  const [pomoPresetMins, setPomoPresetMins] = useState(25);
  const [pomoRemainingSec, setPomoRemainingSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoAmbient, setPomoAmbient] = useState<AmbientSoundKind>('off');
  const [zenOpen, setZenOpen] = useState(false);
  const [zenLinkedTaskId, setZenLinkedTaskId] = useState<string | null>(null);

  // Zero-setup LAN Sync & Offline PWA install state
  const [lanSyncActive, setLanSyncActive] = useState(false);
  const [incomingSyncTasks, setIncomingSyncTasks] = useState<TaskItem[] | null>(null);
  const [installPromptEvent, setInstallPromptEvent] = useState<{ prompt: () => Promise<void> } | null>(null);
  const [waitingSw, setWaitingSw] = useState<ServiceWorker | null>(null);

  const deviceIdRef = useRef<string>(`dev-${Math.random().toString(36).slice(2, 8)}`);
  const lastSyncedAtRef = useRef<number>(0);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [modalInitialHour, setModalInitialHour] = useState<number | undefined>(undefined);

  const stopSpeechRef = useRef<SpeechSessionHandle | null>(null);
  const firedAlarmsRef = useRef<Set<string>>(new Set());
  const nudgedWindowsRef = useRef<Set<string>>(new Set());

  const speechSupported = isSpeechRecognitionSupported();

  const commitTasks = useCallback((updater: (prev: TaskItem[]) => TaskItem[]) => {
    setTasks((prev) => {
      setUndoStack((stack) => [...stack.slice(-14), prev]);
      return updater(prev);
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setTasks(previous);
      setFeedbackText('Undid last calendar change.');
      return stack.slice(0, -1);
    });
  }, []);

  // Global keyboard shortcuts (Ctrl+K Search, Ctrl+Z Undo, N New, T Today, M/W/D View)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEventModalOpen(false);
        setSettingsOpen(false);
        setSearchOpen(false);
        setPaletteOpen(false);
        setScanOpen(false);
        setPulseOpen(false);
        setSharingTask(null);
        setClockOpen(false);
        setPersonalOpen(false);
        setFreeSlotsOpen(false);
        setTemplatesOpen(false);
        setBriefDetailsOpen(false);
        setZenOpen(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (isTyping) return;
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;
      if (eventModalOpen || settingsOpen || searchOpen || paletteOpen || scanOpen || pulseOpen || clockOpen || personalOpen || freeSlotsOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        setEditingTask(null);
        setModalInitialHour(undefined);
        setEventModalOpen(true);
      } else if (key === 't') {
        setSelectedDate(new Date());
      } else if (key === 'm') {
        setCalendarView('month');
      } else if (key === 'w') {
        setCalendarView('week');
      } else if (key === 'd') {
        setCalendarView('day');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoStack.length, handleUndo, eventModalOpen, settingsOpen, searchOpen, paletteOpen, scanOpen, pulseOpen, clockOpen, personalOpen, freeSlotsOpen]);

  // Sync Android widget payload & doze-proof native alarm schedule (debounced for fast slider drags)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncAndroidWidgetState(tasks, settings, now);
      syncAndroidNativeAlarms(tasks, settings.enableHardAlarms, now.getTime(), quickAlarms);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [tasks, quickAlarms, settings, now]);

  useEffect(() => {
    const launchAction = consumeAndroidLaunchAction();
    if (launchAction === 'focus-zen') {
      setZenOpen(true);
    } else if (launchAction === 'voice-capture') {
      setFeedbackText('Quick Tile Voice Capture ready — tap Speak or type your task below.');
    }

    const onSwUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<ServiceWorker>).detail;
      if (detail) setWaitingSw(detail);
    };
    window.addEventListener('cadence:sw-update', onSwUpdate);
    return () => window.removeEventListener('cadence:sw-update', onSwUpdate);
  }, []);

  useEffect(() => {
    applyThemeToDocument(settings.customTheme, settings.themePreset, settings.categoryColors);
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      } catch {
        // ignore
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [settings]);

  useEffect(() => {
    if (!settings.enableMorningBriefing) {
      setBriefBannerVisible(false);
      setBriefDetailsOpen(false);
    }
  }, [settings.enableMorningBriefing]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
        const nextSnaps = saveAutoSnapshot(
          buildVaultPayload({ tasks, settings, customTemplates, quickAlarms })
        );
        setAutoSnapshots(nextSnaps);
      } catch {
        // ignore
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [tasks, settings, customTemplates, quickAlarms]);

  // PWA beforeinstallprompt capture + URL #sync= snapshot handler
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    if (window.location.hash.startsWith('#sync=')) {
      decodeSyncFragment(window.location.hash).then((decoded) => {
        if (decoded && decoded.length > 0) {
          setIncomingSyncTasks(decoded);
        }
      });
    }

    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Zero-setup Wi-Fi LAN Sync (auto-pulls & pushes to Vite /api/sync when on local network)
  useEffect(() => {
    let mounted = true;
    const checkPull = async () => {
      const snap = await pullLanSync();
      if (!mounted || !snap) return;
      setLanSyncActive(true);
      if (snap.updatedAt > lastSyncedAtRef.current && snap.deviceId !== deviceIdRef.current && snap.tasks.length > 0) {
        lastSyncedAtRef.current = snap.updatedAt;
        setTasks((prev) => mergeTaskLists(prev, snap.tasks));
      }
    };
    checkPull();
    const id = window.setInterval(checkPull, 12_000);
    return () => {
      mounted = false;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!lanSyncActive) return;
    const ts = Date.now();
    lastSyncedAtRef.current = ts;
    pushLanSync({
      updatedAt: ts,
      deviceId: deviceIdRef.current,
      tasks,
      quickAlarms,
    });
  }, [tasks, quickAlarms, lanSyncActive]);

  // Lifted Pomodoro countdown & ambient soundscape
  useEffect(() => {
    if (!pomoRunning) {
      stopAmbientFocusSound();
      return;
    }
    startAmbientFocusSound(pomoAmbient);
    const id = window.setInterval(() => {
      setPomoRemainingSec((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          stopAmbientFocusSound();
          playAlarmBurst(settings.alarmTone);
          const msg = `${pomoPresetMins}-min focus timer finished!`;
          setFeedbackText(msg);
          showSystemNotification('Cadence Pomodoro', msg);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning, pomoAmbient, pomoPresetMins, settings.alarmTone]);

  useEffect(() => {
    try {
      localStorage.setItem(QUICK_ALARMS_KEY, JSON.stringify(quickAlarms));
    } catch {
      // ignore
    }
  }, [quickAlarms]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(customTemplates));
    } catch {
      // ignore
    }
  }, [customTemplates]);

  // Free-time gentle notification for Flex Queue tasks
  useEffect(() => {
    const nudge = findCurrentFreeWindowNudge(tasks, settings, now);
    if (!nudge) return;
    const winKey = `${toDateKey(now)}::${nudge.freeUntilLabel}::${nudge.candidate.id}`;
    if (!nudgedWindowsRef.current.has(winKey)) {
      nudgedWindowsRef.current.add(winKey);
      showSystemNotification(
        `Free until ${nudge.freeUntilLabel} (${nudge.freeMinutes}m)`,
        `Good time for: ${nudge.candidate.title}`
      );
    }
  }, [tasks, settings, now]);

  // Clock + Calendar Alarms + Standalone Clock Alarms scheduler
  useEffect(() => {
    const checkAlarmsNow = () => {
      const current = new Date();
      setNow(current);
      const due = findDueAlarms(tasks, firedAlarmsRef.current, current.getTime(), settings.enableHardAlarms);
      if (due.length > 0) {
        const first = due[0];
        setActiveAlarm(first);
        startAlarmRinging(settings.alarmTone, Boolean(first.isHard));
        wakeDesktopForAlarm(first.title, Boolean(first.isHard));
        showSystemNotification(
          first.isHard ? `HARD ALARM (${first.minutesBefore ? `${first.minutesBefore}m` : 'Now'})` : 'Task Alarm',
          first.title
        );
        return;
      }

      const hhmm = format(current, 'HH:mm');
      const todayKey = toDateKey(current);
      for (const qa of quickAlarms) {
        const qaKey = `qa::${qa.id}::${todayKey}::${qa.time}`;
        if (qa.time === hhmm && !firedAlarmsRef.current.has(qaKey)) {
          firedAlarmsRef.current.add(qaKey);
          const isHard = Boolean(settings.enableHardAlarms && (qa.hardAlarm ?? true));
          setActiveAlarm({
            id: qaKey,
            taskId: qa.id,
            title: qa.label,
            kind: 'clock_alarm',
            scheduledForIso: current.toISOString(),
            isHard,
          });
          startAlarmRinging(settings.alarmTone, isHard);
          wakeDesktopForAlarm(qa.label, isHard);
          showSystemNotification('Cadence Clock Alarm', qa.label);
          break;
        }
      }
    };

    checkAlarmsNow();
    const onWake = () => {
      if (document.visibilityState === 'visible') {
        checkAlarmsNow();
      }
    };
    window.addEventListener('focus', checkAlarmsNow);
    document.addEventListener('visibilitychange', onWake);
    const id = window.setInterval(checkAlarmsNow, 5_000);
    return () => {
      window.removeEventListener('focus', checkAlarmsNow);
      document.removeEventListener('visibilitychange', onWake);
      window.clearInterval(id);
    };
  }, [tasks, quickAlarms, settings.alarmTone, settings.enableHardAlarms]);

  const markBriefSeenToday = () => {
    try {
      localStorage.setItem(LAST_BRIEF_KEY, format(new Date(), 'yyyy-MM-dd'));
    } catch {
      // ignore
    }
    setBriefBannerVisible(false);
  };

  const handleToggleComplete = (task: TaskItem) => {
    const canonical = tasks.find((t) => t.id === task.id) || task;
    if (canonical.recurrenceRule) {
      const dateKey = toDateKey(new Date(task.startIso));
      const nextDone = !task.completed;
      if (nextDone) playCompletionTick(settings.soundFeedback);
      commitTasks((prev) =>
        prev.map((t) => {
          if (t.id !== canonical.id) return t;
          const prevOverrides = t.dateOverrides || {};
          return {
            ...t,
            dateOverrides: {
              ...prevOverrides,
              [dateKey]: {
                ...(prevOverrides[dateKey] || {}),
                completed: nextDone,
              },
            },
          };
        })
      );
      setFeedbackText(
        nextDone
          ? `Completed "${canonical.title}" for ${format(new Date(task.startIso), 'MMM d')} only.`
          : `Reopened "${canonical.title}" for ${format(new Date(task.startIso), 'MMM d')}.`
      );
      return;
    }

    const nextCompleted = !canonical.completed;
    if (nextCompleted) playCompletionTick(settings.soundFeedback);
    commitTasks((prev) =>
      prev.map((t) =>
        t.id === canonical.id
          ? { ...t, completed: nextCompleted, completedAt: nextCompleted ? new Date().toISOString() : undefined }
          : t
      )
    );
    setFeedbackText(nextCompleted ? `Completed "${canonical.title}".` : `Reopened "${canonical.title}".`);
  };

  const handleIncrementProgress = (taskId: string, delta: number) => {
    playCompletionTick(settings.soundFeedback);
    commitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const target = t.targetCount ?? 1;
        const nextVal = Math.max(0, (t.completedCount ?? 0) + delta);
        const doneNow = nextVal >= target;
        return {
          ...t,
          completedCount: Math.min(target, nextVal),
          completed: doneNow,
          completedAt: doneNow ? new Date().toISOString() : undefined,
        };
      })
    );
  };

  const handleToggleChecklistItem = (taskId: string, itemId: string) => {
    playCompletionTick(settings.soundFeedback);
    commitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !t.checklist) return t;
        return {
          ...t,
          checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
        };
      })
    );
  };

  const handleDeleteTask = (task: TaskItem) => {
    playUiSound('remove', settings.soundFeedback);
    commitTasks((prev) => prev.filter((t) => t.id !== task.id));
    setFeedbackText(`Removed "${task.title}".`);
  };

  const handleToggleAlarm = (task: TaskItem) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, alarmEnabled: !t.alarmEnabled } : t)));
  };

  const handleRescheduleTask = (taskId: string, newStartIso: string, newEndIso: string) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;

    if (target.recurrenceRule) {
      setPendingSeriesChoice({
        taskId,
        title: target.title,
        dateKey: toDateKey(selectedDate),
        newStartIso,
        newEndIso,
      });
      return;
    }

    commitTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, startIso: newStartIso, endIso: newEndIso } : t))
    );
    setFeedbackText(
      `Moved "${target.title}" to ${format(new Date(newStartIso), 'EEE, MMM d · HH:mm')}–${format(
        new Date(newEndIso),
        'HH:mm'
      )}.`
    );
  };

  const handleDropTaskToSlot = (taskId: string, targetDate: Date, targetHour: number) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    const durMs = Math.max(
      15 * 60_000,
      new Date(target.endIso).getTime() - new Date(target.startIso).getTime()
    );
    const newStart = setSeconds(setMinutes(setHours(targetDate, targetHour), 0), 0);
    const newEnd = new Date(newStart.getTime() + durMs);

    if (target.recurrenceRule) {
      setPendingSeriesChoice({
        taskId,
        title: target.title,
        dateKey: toDateKey(targetDate),
        newStartIso: newStart.toISOString(),
        newEndIso: newEnd.toISOString(),
      });
      return;
    }

    commitTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, isBacklog: false, alarmEnabled: true, startIso: newStart.toISOString(), endIso: newEnd.toISOString() }
          : t
      )
    );
    setSelectedDate(targetDate);
    setFeedbackText(`Scheduled "${target.title}" at ${format(newStart, 'EEE, MMM d · HH:mm')}.`);
  };

  const applyPendingSeriesReschedule = (scope: 'only_day' | 'entire_series') => {
    if (!pendingSeriesChoice) return;
    const { taskId, title, dateKey, newStartIso, newEndIso } = pendingSeriesChoice;

    commitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        if (scope === 'only_day') {
          const prevOverrides = t.dateOverrides || {};
          return {
            ...t,
            dateOverrides: {
              ...prevOverrides,
              [dateKey]: {
                ...(prevOverrides[dateKey] || {}),
                startIso: newStartIso,
                endIso: newEndIso,
              },
            },
          };
        }
        return { ...t, startIso: newStartIso, endIso: newEndIso };
      })
    );

    setFeedbackText(
      scope === 'only_day'
        ? `Moved "${title}" on ${dateKey} only to ${format(new Date(newStartIso), 'HH:mm')}–${format(
            new Date(newEndIso),
            'HH:mm'
          )}.`
        : `Updated entire "${title}" series to ${format(new Date(newStartIso), 'HH:mm')}–${format(
            new Date(newEndIso),
            'HH:mm'
          )}.`
    );
    setPendingSeriesChoice(null);
  };

  const handleConfirmSaveToPersonal = (includeGiftPrep: boolean) => {
    if (!pendingPersonalPrompt) return;
    const { taskId, title, kind, startIso } = pendingPersonalPrompt;
    const isMonthly = kind === 'bill';
    const labelMap: Record<PersonalKind, string> = {
      birthday: 'Yearly · Birthday',
      anniversary: 'Yearly · Anniversary',
      occasion: 'Yearly · Occasion',
      bill: 'Monthly · Bill',
      renewal: 'Yearly · Renewal',
    };

    commitTasks((prev) => {
      const updated = prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              personalKind: kind,
              recurrenceRule: isMonthly ? 'RRULE:FREQ=MONTHLY' : 'RRULE:FREQ=YEARLY',
              recurrenceLabel: labelMap[kind],
              reminderMinutes: 1440,
              category: 'deadline' as const,
              reasoning: `Saved in Personal (${labelMap[kind]}).`,
            }
          : t
      );

      if (includeGiftPrep && (kind === 'birthday' || kind === 'anniversary' || kind === 'occasion')) {
        const eventDay = startOfDay(new Date(startIso));
        const giftStart = setSeconds(setMinutes(setHours(addDays(eventDay, -4), 18), 0), 0);
        if (giftStart.getTime() > Date.now()) {
          updated.push({
            id: `prep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            title: `Prep / gift for ${title}`,
            startIso: giftStart.toISOString(),
            endIso: new Date(giftStart.getTime() + 30 * 60_000).toISOString(),
            reminderMinutes: 60,
            alarmEnabled: true,
            completed: false,
            source: 'local',
            category: 'deadline',
            reasoning: '4 days prior reminder for Personal occasion.',
          });
        }
      }
      return updated;
    });

    setFeedbackText(`Saved "${title}" to Personal${includeGiftPrep ? ' with a 4-day advance reminder' : ''}.`);
    setPendingPersonalPrompt(null);
  };

  const findRolloverSlotToday = (durationMins: number, currentTasks: TaskItem[]): { startIso: string; endIso: string } => {
    const today = startOfDay(now);
    const startHour = Math.max(now.getHours() + 1, settings.dayStartHour);
    const occupied = currentTasks
      .filter((t) => !t.completed && isSameDay(new Date(t.startIso), today))
      .map((t) => ({ s: new Date(t.startIso).getTime(), e: new Date(t.endIso).getTime() }));

    for (let m = startHour * 60; m + durationMins <= 22 * 60; m += 15) {
      const candStart = new Date(today.getTime() + m * 60_000);
      const candEnd = new Date(candStart.getTime() + durationMins * 60_000);
      if (!occupied.some((b) => candStart.getTime() < b.e && candEnd.getTime() > b.s)) {
        return { startIso: candStart.toISOString(), endIso: candEnd.toISOString() };
      }
    }
    const fallback = setSeconds(setMinutes(setHours(today, Math.min(21, startHour)), 0), 0);
    return { startIso: fallback.toISOString(), endIso: new Date(fallback.getTime() + durationMins * 60_000).toISOString() };
  };

  const handleRolloverToToday = (task: TaskItem, shrink15m = false) => {
    const origDur = Math.max(
      15,
      Math.round((new Date(task.endIso).getTime() - new Date(task.startIso).getTime()) / 60_000)
    );
    const dur = shrink15m ? 15 : origDur;
    const slot = findRolloverSlotToday(dur, tasks);
    commitTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              startIso: slot.startIso,
              endIso: slot.endIso,
              reasoning: shrink15m ? 'Shrunk to a 15-min micro-task for today.' : 'Rolled over to today.',
            }
          : t
      )
    );
    setSelectedDate(new Date());
    setFeedbackText(
      shrink15m
        ? `Shrunk "${task.title}" to 15m today at ${format(new Date(slot.startIso), 'HH:mm')}.`
        : `Moved "${task.title}" to today at ${format(new Date(slot.startIso), 'HH:mm')}.`
    );
  };

  const handleMoveAllRolloverToday = (overdue: TaskItem[]) => {
    commitTasks((prev) => {
      let running = [...prev];
      for (const item of overdue) {
        const dur = Math.max(
          15,
          Math.round((new Date(item.endIso).getTime() - new Date(item.startIso).getTime()) / 60_000)
        );
        const slot = findRolloverSlotToday(dur, running);
        running = running.map((t) =>
          t.id === item.id ? { ...t, startIso: slot.startIso, endIso: slot.endIso, reasoning: 'Rolled over to today.' } : t
        );
      }
      return running;
    });
    setSelectedDate(new Date());
    setFeedbackText(`Moved ${overdue.length} unfinished tasks to open slots today.`);
  };

  const handleImportIcs = (icsText: string) => {
    const imported = parseIcsToTasks(icsText, settings.defaultReminderMinutes);
    if (imported.length === 0) {
      setFeedbackText('No valid events found in that .ics file.');
      return;
    }
    commitTasks((prev) => [...prev, ...imported]);
    setSelectedDate(new Date(imported[0].startIso));
    setFeedbackText(`Imported ${imported.length} event${imported.length === 1 ? '' : 's'} into Cadence.`);
  };

  const handleExportIcs = () => {
    const ics = exportTasksToIcs(tasks);
    downloadTextFile(`cadence-calendar-${format(new Date(), 'yyyy-MM-dd')}.ics`, ics, 'text/calendar;charset=utf-8');
    setFeedbackText(`Exported ${tasks.length} calendar events (.ics).`);
  };

  const handleExportVault = () => {
    const vault = buildVaultPayload({ tasks, settings, customTemplates, quickAlarms });
    exportVaultToFile(vault);
    setFeedbackText(`Exported full Cadence vault (${tasks.length} tasks + themes & settings).`);
  };

  const handleRestoreVault = (vault: CadenceVault) => {
    // Save current state as a safety snapshot before restoring
    saveAutoSnapshot(buildVaultPayload({ tasks, settings, customTemplates, quickAlarms }), true);
    commitTasks(() => vault.tasks);
    if (vault.settings) {
      setSettings((prev) => ({
        ...prev,
        ...vault.settings,
        customTheme: { ...prev.customTheme, ...(vault.settings?.customTheme || {}) },
        categoryColors: { ...prev.categoryColors, ...(vault.settings?.categoryColors || {}) },
        routineProfile: { ...prev.routineProfile, ...(vault.settings?.routineProfile || {}) },
      }));
    }
    if (vault.customTemplates) setCustomTemplates(vault.customTemplates);
    if (vault.quickAlarms) setQuickAlarms(vault.quickAlarms);
    setAutoSnapshots(loadAutoSnapshots());
    setFeedbackText(`Restored ${vault.tasks.length} tasks from Cadence vault backup.`);
  };

  const handleCreateSnapshotNow = () => {
    const next = saveAutoSnapshot(
      buildVaultPayload({ tasks, settings, customTemplates, quickAlarms }),
      true
    );
    setAutoSnapshots(next);
    setFeedbackText(`Saved local safety snapshot (${tasks.length} tasks).`);
  };

  const handleWipeAllData = async () => {
    try {
      for (const k of [
        TASKS_KEY,
        LEGACY_DEMO_TASKS_KEY,
        SETTINGS_KEY,
        AUTO_SNAPSHOTS_KEY,
        CUSTOM_TEMPLATES_KEY,
        QUICK_ALARMS_KEY,
        LAST_BRIEF_KEY,
        TOUR_DONE_KEY,
      ]) {
        localStorage.removeItem(k);
      }
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      // ignore
    }
    setTasks([]);
    setUndoStack([]);
    setCustomTemplates([]);
    setQuickAlarms([]);
    setAutoSnapshots([]);
    setSettings({ ...DEFAULT_SETTINGS });
    setSettingsOpen(false);
    setFeedbackText('Erased all local tasks, snapshots, and offline caches on this device.');
  };

  const openNewEventModal = (date: Date, hour?: number) => {
    setSelectedDate(date);
    setEditingTask(null);
    setModalInitialHour(hour);
    setEventModalOpen(true);
  };

  const openEditEventModal = (task: TaskItem) => {
    const canonical = tasks.find((t) => t.id === task.id) || task;
    setEditingTask(canonical);
    setModalInitialHour(undefined);
    setEventModalOpen(true);
  };

  const handleCommand = async (rawCommand: string) => {
    const text = rawCommand.trim();
    if (!text || isProcessing) return;

    void unlockAlarmAudio();
    setIsProcessing(true);
    setInputValue('');
    try {
      const parsed = await parseCommandWithAI(text, tasks, settings, quickAlarms);
      const { actions: extraActions, ...primaryAction } = parsed;
      const allActions = [primaryAction, ...(extraActions || [])];
      const hasCompoundActions = allActions.length > 1;

      // Single-intent mixed-bucket Voice Triage flow
      if (
        !hasCompoundActions &&
        primaryAction.intent === 'create' &&
        primaryAction.triageItems &&
        primaryAction.triageItems.length >= 2
      ) {
        setPendingTriageItems(primaryAction.triageItems);
        if (
          settings.enableSmartPrepSuggestions &&
          primaryAction.suggestedPrepTasks &&
          primaryAction.suggestedPrepTasks.length > 0
        ) {
          setPendingPrepSuggestions(primaryAction.suggestedPrepTasks);
        }
        setFeedbackText(parsed.spokenReply);
        speakText(parsed.spokenReply, settings.voiceConfirmation);
        return;
      }

      let workingTasks = [...tasks];
      let mutated = false;
      let nextSelectedDate: Date | null = null;
      let nextActiveTab: TaskFilterTab | null = null;
      let collidedTitle: string | undefined;
      let createdSound = false;
      let removedSound = false;
      let prepAcc: ParsedTaskDraft[] = [];
      let personalCandidate: { taskId: string; title: string; kind: PersonalKind; startIso: string } | null = null;

      for (const act of allActions) {
        if (act.intent === 'create' && act.tasks && act.tasks.length > 0) {
          const createdList: TaskItem[] = act.tasks.map((draft, i) => ({
            id: `local-${Date.now()}-${mutated ? 1 : 0}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            ...draft,
            completed: false,
            source: 'local',
          }));

          collidedTitle =
            collidedTitle ||
            createdList
              .filter((c) => !c.isBacklog && !c.allDay)
              .map((c) => {
                const cs = new Date(c.startIso).getTime();
                const ce = new Date(c.endIso).getTime();
                return workingTasks.find((existing) => {
                  if (existing.completed || existing.isBacklog || existing.allDay) return false;
                  const es = new Date(existing.startIso).getTime();
                  const ee = new Date(existing.endIso).getTime();
                  return cs < ee && ce > es;
                });
              })
              .find(Boolean)?.title;

          workingTasks = [...workingTasks, ...createdList];
          mutated = true;
          createdSound = true;
          nextSelectedDate = nextSelectedDate || new Date(createdList[0].startIso);
          nextActiveTab = nextActiveTab || (createdList.every((c) => c.isBacklog) ? 'backlog' : 'day');

          if (act.personalPromptCandidate && !personalCandidate) {
            const target = createdList[act.personalPromptCandidate.taskIndex] || createdList[0];
            personalCandidate = {
              taskId: target.id,
              title: target.title,
              kind: act.personalPromptCandidate.kind,
              startIso: target.startIso,
            };
          }
          if (settings.enableSmartPrepSuggestions && act.suggestedPrepTasks && act.suggestedPrepTasks.length > 0) {
            prepAcc = [...prepAcc, ...act.suggestedPrepTasks].slice(0, 4);
          }
        } else if (act.intent === 'ripple_shift') {
          const mins = act.shiftMinutes ?? 30;
          const { nextTasks, movedCount } = applyRunningLateRipple(workingTasks, mins, now);
          if (movedCount > 0) {
            workingTasks = nextTasks;
            mutated = true;
          }
        } else if (act.intent === 'query' && act.targetTaskId) {
          const found = workingTasks.find((t) => t.id === act.targetTaskId);
          if (found) {
            nextSelectedDate = new Date(found.startIso);
            nextActiveTab = 'day';
          }
        } else if (act.intent === 'skip_today' && act.targetTaskId) {
          const todayKey = toDateKey(now);
          workingTasks = workingTasks.map((t) =>
            t.id === act.targetTaskId
              ? {
                  ...t,
                  dateOverrides: {
                    ...(t.dateOverrides || {}),
                    [todayKey]: { ...(t.dateOverrides?.[todayKey] || {}), skipped: true },
                  },
                }
              : t
          );
          mutated = true;
        } else if (act.intent === 'clear_completed') {
          workingTasks = workingTasks.filter((t) => !t.completed);
          mutated = true;
          removedSound = true;
        } else if (act.intent === 'progress' && act.targetTaskId) {
          const delta = act.progressDelta ?? 1;
          workingTasks = workingTasks.map((t) => {
            if (t.id !== act.targetTaskId) return t;
            const target = t.targetCount ?? 1;
            const nextCount = Math.max(0, Math.min(target, (t.completedCount ?? 0) + delta));
            return {
              ...t,
              completedCount: nextCount,
              completed: nextCount >= target,
              completedAt: nextCount >= target ? new Date().toISOString() : undefined,
            };
          });
          mutated = true;
        } else if (act.intent === 'complete' && act.targetTaskId) {
          workingTasks = workingTasks.map((t) =>
            t.id === act.targetTaskId ? { ...t, completed: true, completedAt: new Date().toISOString() } : t
          );
          mutated = true;
        } else if (act.intent === 'delete' && act.targetTaskId) {
          workingTasks = workingTasks.filter((t) => t.id !== act.targetTaskId);
          mutated = true;
          removedSound = true;
        } else if (act.intent === 'reschedule' && act.targetTaskId && act.newStartIso && act.newEndIso) {
          workingTasks = workingTasks.map((t) => {
            if (t.id !== act.targetTaskId) return t;
            if (act.overrideOnlyToday && t.recurrenceRule) {
              const todayKey = toDateKey(new Date(act.newStartIso!));
              return {
                ...t,
                dateOverrides: {
                  ...(t.dateOverrides || {}),
                  [todayKey]: {
                    ...(t.dateOverrides?.[todayKey] || {}),
                    startIso: act.newStartIso!,
                    endIso: act.newEndIso!,
                  },
                },
              };
            }
            return { ...t, startIso: act.newStartIso!, endIso: act.newEndIso! };
          });
          mutated = true;
          nextSelectedDate = nextSelectedDate || new Date(act.newStartIso);
        }
      }

      if (mutated) {
        commitTasks(() => workingTasks);
      }
      if (createdSound) playUiSound('add', settings.soundFeedback);
      else if (removedSound) playUiSound('remove', settings.soundFeedback);
      if (nextSelectedDate) setSelectedDate(nextSelectedDate);
      if (nextActiveTab) setActiveTab(nextActiveTab);
      setPendingPersonalPrompt(personalCandidate);
      setPendingPrepSuggestions(prepAcc);

      const reply = collidedTitle
        ? `${parsed.spokenReply} (Note: overlaps with "${collidedTitle}" — drag to adjust or click Undo.)`
        : parsed.spokenReply;
      setFeedbackText(reply);
      speakText(reply, settings.voiceConfirmation);
    } catch (err) {
      setFeedbackText(err instanceof Error ? err.message : 'Could not process command.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAcceptPrepSuggestions = (selected: ParsedTaskDraft[]) => {
    const additions: TaskItem[] = selected.map((draft, i) => ({
      id: `prep-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      ...draft,
      completed: false,
      source: 'local',
    }));
    commitTasks((prev) => [...prev, ...additions]);
    setPendingPrepSuggestions([]);
    setFeedbackText(`Added ${additions.length} prep task${additions.length === 1 ? '' : 's'} to your calendar.`);
  };

  const handleToggleListen = async () => {
    if (isListening) {
      stopSpeechRef.current?.stop();
      setIsListening(false);
      return;
    }

    setIsListening(true);
    if (hasAiCapability(settings.geminiApiKey) && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      stopSpeechRef.current = await startRecordedSpeechSession(settings.geminiApiKey, {
        onStatus: (msg) => setFeedbackText(msg),
        onLevel: (lvl) => setMicLevel(lvl),
        onFinal: (finalText) => {
          setInputValue(finalText);
          handleCommand(finalText);
        },
        onError: (msg) => setFeedbackText(msg),
        onEnd: () => {
          setIsListening(false);
          setMicLevel(0);
        },
      });
      return;
    }

    setFeedbackText('Listening…');
    stopSpeechRef.current = startBrowserSpeechSession({
      onInterim: (transcript) => setInputValue(transcript),
      onFinal: (finalText) => {
        setInputValue(finalText);
        handleCommand(finalText);
      },
      onError: (msg) => setFeedbackText(msg),
      onEnd: () => setIsListening(false),
    });
  };

  const handleCancelListen = () => {
    stopSpeechRef.current?.cancel();
    setIsListening(false);
    setMicLevel(0);
  };

  const handleDismissAlarm = () => {
    stopAlarmRinging();
    setActiveAlarm(null);
  };

  const handleSnoozeAlarm = (minutes: number) => {
    if (!activeAlarm) return;
    stopAlarmRinging();
    const nextStart = new Date(Date.now() + minutes * 60_000).toISOString();
    const target = tasks.find((t) => t.id === activeAlarm.taskId);
    if (target && !target.recurrenceRule) {
      const durationMs = new Date(target.endIso).getTime() - new Date(target.startIso).getTime();
      const nextEnd = new Date(Date.now() + minutes * 60_000 + Math.max(1800_000, durationMs)).toISOString();
      commitTasks((prev) =>
        prev.map((t) => (t.id === target.id ? { ...t, startIso: nextStart, endIso: nextEnd } : t))
      );
    }
    setFeedbackText(`Snoozed "${activeAlarm.title}" for ${minutes} minutes.`);
    setActiveAlarm(null);
  };

  const handleRunningLate = (minutes: number) => {
    const { nextTasks, movedCount } = applyRunningLateRipple(tasks, minutes, now);
    if (movedCount === 0) {
      setFeedbackText('No flexible upcoming tasks today to shift.');
      return;
    }
    commitTasks(() => nextTasks);
    setFeedbackText(`Running late: shifted ${movedCount} flexible task${movedCount === 1 ? '' : 's'} by ${minutes}m.`);
  };

  const handleMarkDoneFromAlarm = (taskId: string) => {
    stopAlarmRinging();
    setActiveAlarm(null);
    const target = tasks.find((t) => t.id === taskId);
    if (target && !target.completed) {
      handleToggleComplete(target);
    }
  };

  const dayPendingCount = tasks.filter((t) => !t.completed && occursOnDate(t, selectedDate)).length;
  const freeWindowNudge = findCurrentFreeWindowNudge(tasks, settings, now);
  const workloadInfo = computeDayWorkload(tasks, settings, selectedDate);
  const allTemplates = [...DAY_TEMPLATES, ...customTemplates];
  const dayScheduledTasks = tasks
    .filter((t) => !t.isBacklog && occursOnDate(t, selectedDate))
    .map((t) => projectTaskToDate(t, selectedDate));

  // Next up live countdown pill for Today
  const nextUpcomingToday = tasks
    .filter((t) => occursOnDate(t, now))
    .map((t) => projectTaskToDate(t, now))
    .filter((t) => !t.completed && new Date(t.startIso).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime())[0];

  const nextDiffMins = nextUpcomingToday ? differenceInMinutes(new Date(nextUpcomingToday.startIso), now) : null;
  const nextUpLabel =
    nextUpcomingToday && nextDiffMins !== null
      ? nextDiffMins < 60
        ? `Next: ${nextUpcomingToday.title} in ${Math.max(1, nextDiffMins)}m`
        : `Next: ${nextUpcomingToday.title} at ${format(new Date(nextUpcomingToday.startIso), 'HH:mm')}`
      : null;

  return (
    <div className="app-shell">
      <ThemeAtmosphere
        presetId={settings.themePreset}
        effect={settings.customTheme.effect || 'none'}
        backgroundImage={settings.customTheme.backgroundImage}
        backgroundBlur={settings.customTheme.backgroundBlur}
        backgroundDim={settings.customTheme.backgroundDim}
      />
      <TopBar
        hasGeminiKey={hasAiCapability(settings.geminiApiKey)}
        aiMode={getAiMode(settings.geminiApiKey)}
        theme={settings.theme}
        showBriefButton={settings.enableMorningBriefing}
        activePomodoroLabel={
          pomoRunning
            ? `${String(Math.floor(pomoRemainingSec / 60)).padStart(2, '0')}:${String(pomoRemainingSec % 60).padStart(2, '0')}`
            : null
        }
        canUndo={undoStack.length > 0}
        onUndo={handleUndo}
        onOpenBrief={() => {
          setBriefDetailsOpen(true);
          markBriefSeenToday();
        }}
        onOpenPersonal={() => setPersonalOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenScan={() => setScanOpen(true)}
        onOpenPulse={() => setPulseOpen(true)}
        onOpenClock={() => setClockOpen(true)}
        onNewEvent={() => openNewEventModal(selectedDate)}
        onToggleTheme={() =>
          setSettings((s) => {
            const currentlyDark = isColorDark(s.customTheme.canvas);
            const nextMode: 'light' | 'dark' = currentlyDark ? 'light' : 'dark';
            const nextConfig = resolveThemeConfig(s.themePreset, nextMode);
            return {
              ...s,
              theme: nextMode,
              customTheme: {
                ...nextConfig,
                backgroundImage: s.customTheme.backgroundImage,
                backgroundBlur: s.customTheme.backgroundBlur,
                backgroundDim: s.customTheme.backgroundDim,
              },
            };
          })
        }
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <AlarmOverlay
        alarm={activeAlarm}
        onDismiss={handleDismissAlarm}
        onSnooze={handleSnoozeAlarm}
        onMarkDone={handleMarkDoneFromAlarm}
      />

      <div className="app-scroll-body">
        <MorningBrief
          bannerVisible={settings.enableMorningBriefing && briefBannerVisible}
          detailsOpen={briefDetailsOpen}
          tasks={tasks}
          now={now}
          dayStartHour={settings.dayStartHour}
          dayEndHour={settings.dayEndHour}
          onOpenDetails={() => {
            setBriefDetailsOpen(true);
            markBriefSeenToday();
          }}
          onDismissBanner={markBriefSeenToday}
          onCloseDetails={() => setBriefDetailsOpen(false)}
          onSpeakBrief={(summary) => speakText(summary, true)}
        />

        <div className="mobile-view-switch-wrap">
          <div className="mobile-view-switch" role="tablist" aria-label="Workspace view">
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'schedule'}
              className={mobilePane === 'schedule' ? 'active' : ''}
              onClick={() => setMobilePane('schedule')}
            >
              <span>Schedule</span>
              {dayPendingCount > 0 && <span className="mobile-tab-badge">{dayPendingCount}</span>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'calendar'}
              className={mobilePane === 'calendar' ? 'active' : ''}
              onClick={() => setMobilePane('calendar')}
            >
              <span>Calendar</span>
            </button>
          </div>
        </div>

        <main className="workspace" data-mobile-pane={mobilePane}>
          <div className="workspace-schedule-pane">
          <div className="day-hero">
            <div>
              <h1 className="day-heading">
                {isSameDay(selectedDate, now) ? 'Today' : format(selectedDate, 'EEEE, MMM d')}
              </h1>
              <div className="day-meta">
                <span>{format(selectedDate, 'EEEE, MMM d, yyyy')}</span>
                <span>·</span>
                <span className="mono">{format(now, 'HH:mm')}</span>
                <span>·</span>
                <span>
                  {dayPendingCount === 0
                    ? 'Clear schedule'
                    : `${dayPendingCount} task${dayPendingCount === 1 ? '' : 's'} remaining`}
                </span>
                {workloadInfo.scheduledHours > 0 && (
                  <span
                    className={`mono ${workloadInfo.overloaded ? 'meta-chip overlap-chip' : ''}`}
                    title={
                      workloadInfo.overloaded
                        ? 'Heavy day — consider moving a flexible task to tomorrow'
                        : 'Scheduled hours vs waking day'
                    }
                  >
                    · {workloadInfo.scheduledHours}h / {workloadInfo.availableHours}h
                    {workloadInfo.overloaded ? ' (Heavy)' : ''}
                  </span>
                )}
                {nextUpLabel && isSameDay(selectedDate, now) && <span className="next-up-pill">{nextUpLabel}</span>}
              </div>
            </div>

            <div className="date-nav">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedDate((d) => subDays(d, 1))}
                aria-label="Previous day"
              >
                <ChevronLeft size={15} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setSelectedDate(new Date())}>
                Today
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedDate((d) => addDays(d, 1))}
                aria-label="Next day"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <OverdueRollover
            tasks={tasks}
            now={now}
            enabled={settings.enableOverdueRollover}
            onMoveToToday={(t) => handleRolloverToToday(t, false)}
            onShrinkTo15m={(t) => handleRolloverToToday(t, true)}
            onDropTask={handleDeleteTask}
            onMoveAllToday={handleMoveAllRolloverToday}
          />

          {freeWindowNudge && freeWindowNudge.candidate.id !== dismissedNudgeId && (
            <div className="nudge-card" role="region" aria-label="Free-time suggestion">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 200 }}>
                <Sparkles size={15} color="var(--success)" />
                <div style={{ fontSize: 12.5 }}>
                  <strong>
                    Free until {freeWindowNudge.freeUntilLabel} ({freeWindowNudge.freeMinutes}m)
                  </strong>{' '}
                  — Great time for <strong>{freeWindowNudge.candidate.title}</strong>
                  {freeWindowNudge.candidate.targetCount
                    ? ` (${freeWindowNudge.candidate.completedCount ?? 0}/${freeWindowNudge.candidate.targetCount})`
                    : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {freeWindowNudge.candidate.targetCount ? (
                  <button
                    type="button"
                    className="icon-btn primary"
                    style={{ height: 27, fontSize: 11.5 }}
                    onClick={() => handleIncrementProgress(freeWindowNudge.candidate.id, 1)}
                  >
                    +1 Done
                  </button>
                ) : (
                  <button
                    type="button"
                    className="icon-btn primary"
                    style={{ height: 27, fontSize: 11.5 }}
                    onClick={() => handleToggleComplete(freeWindowNudge.candidate)}
                  >
                    Mark Done
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 27, fontSize: 11.5 }}
                  onClick={() => setDismissedNudgeId(freeWindowNudge.candidate.id)}
                >
                  Not Now
                </button>
              </div>
            </div>
          )}

          {isSameDay(selectedDate, now) && dayPendingCount > 0 && (
            <div className="running-late-bar">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Clock size={13} color="var(--accent)" />
                <span>Running late? Shift flexible tasks:</span>
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                  onClick={() => handleRunningLate(30)}
                >
                  +30m
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                  onClick={() => handleRunningLate(60)}
                >
                  +1h
                </button>
              </div>
            </div>
          )}

          <TaskList
            tasks={tasks}
            selectedDate={selectedDate}
            activeTab={activeTab}
            showHabitStreaks={settings.enableHabitStreaks}
            onChangeTab={setActiveTab}
            onToggleComplete={handleToggleComplete}
            onFreezeHabitDay={(task) => {
              const dateKey = toDateKey(selectedDate);
              const currentlyFrozen = Boolean(task.dateOverrides?.[dateKey]?.frozen);
              commitTasks((prev) =>
                prev.map((t) =>
                  t.id === task.id
                    ? {
                        ...t,
                        dateOverrides: {
                          ...(t.dateOverrides || {}),
                          [dateKey]: {
                            ...(t.dateOverrides?.[dateKey] || {}),
                            frozen: !currentlyFrozen,
                          },
                        },
                      }
                    : t
                )
              );
              setFeedbackText(
                currentlyFrozen
                  ? `Removed streak freeze on "${task.title}" for ${dateKey}.`
                  : `Froze "${task.title}" for ${dateKey} — your streak stays safe while resting!`
              );
            }}
            onIncrementProgress={handleIncrementProgress}
            onQuickAddBacklog={async (rawTitle) => {
              const parsed = await parseCommandWithAI(rawTitle, tasks, settings);
              if (parsed.tasks && parsed.tasks.length > 0) {
                const draft = parsed.tasks[0];
                const item: TaskItem = {
                  id: `flex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  ...draft,
                  isBacklog: true,
                  alarmEnabled: false,
                  completed: false,
                  source: 'local',
                };
                commitTasks((prev) => [...prev, item]);
                playUiSound('add', settings.soundFeedback);
                setFeedbackText(`Added "${item.title}" to Flex Queue.`);
              }
            }}
            onToggleChecklistItem={handleToggleChecklistItem}
            onEditTask={openEditEventModal}
            onShareTask={(t) => setSharingTask(t)}
            onToggleAlarm={handleToggleAlarm}
            onDeleteTask={handleDeleteTask}
          />
        </div>

        <div className="workspace-calendar-pane">
          <CalendarPanel
            tasks={tasks}
            selectedDate={selectedDate}
            now={now}
            viewMode={calendarView}
            onChangeViewMode={setCalendarView}
            onSelectDate={(d) => {
              setSelectedDate(d);
              setActiveTab('day');
              setMobilePane('schedule');
            }}
            onSelectTask={openEditEventModal}
            onQuickCreateOnDate={openNewEventModal}
            onRescheduleTask={handleRescheduleTask}
            onDropTaskToSlot={handleDropTaskToSlot}
            onOpenFreeSlots={() => setFreeSlotsOpen(true)}
            onOpenTemplates={() => setTemplatesOpen(true)}
          />
        </div>
      </main>
      </div>

      <VoiceDock
        inputValue={inputValue}
        isListening={isListening}
        micLevel={micLevel}
        isProcessing={isProcessing}
        speechSupported={speechSupported}
        feedbackText={feedbackText}
        canUndo={undoStack.length > 0}
        topSlot={
          <>
            {waitingSw && (
              <div className="prep-card" role="status" aria-label="App update available">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>
                    A newer version of <strong>Cadence</strong> is ready. Reload to apply?
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="icon-btn primary"
                      onClick={() => {
                        waitingSw.postMessage('SKIP_WAITING');
                        window.location.reload();
                      }}
                    >
                      Reload Now
                    </button>
                    <button type="button" className="icon-btn" onClick={() => setWaitingSw(null)}>
                      Later
                    </button>
                  </div>
                </div>
              </div>
            )}

            {incomingSyncTasks && (
              <div className="prep-card" role="dialog" aria-label="Incoming cross-device sync">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>
                    Found <strong>{incomingSyncTasks.length} synced tasks</strong> from another device link. Merge them into your calendar?
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="icon-btn primary"
                      onClick={() => {
                        commitTasks((prev) => mergeTaskLists(prev, incomingSyncTasks));
                        setIncomingSyncTasks(null);
                        window.history.replaceState(null, '', window.location.pathname);
                        setFeedbackText(`Merged ${incomingSyncTasks.length} synced tasks into Cadence.`);
                      }}
                    >
                      Merge Tasks
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        setIncomingSyncTasks(null);
                        window.history.replaceState(null, '', window.location.pathname);
                      }}
                    >
                      Ignore
                    </button>
                  </div>
                </div>
              </div>
            )}

            {pendingPersonalPrompt && (
              <div className="prep-card" role="dialog" aria-label="Save to Personal">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 500 }}>
                    <Heart size={14} color="var(--accent)" />
                    <span>
                      Save <strong>{pendingPersonalPrompt.title}</strong> to <strong>Personal</strong> ({pendingPersonalPrompt.kind})?
                    </span>
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="icon-btn primary"
                      onClick={() => handleConfirmSaveToPersonal(true)}
                    >
                      Yes, Save + 4d Prep
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => handleConfirmSaveToPersonal(false)}
                    >
                      Yes, Save Only
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setPendingPersonalPrompt(null)}
                    >
                      Just This Once
                    </button>
                  </div>
                </div>
              </div>
            )}

            {pendingSeriesChoice && (
              <div className="prep-card" role="dialog" aria-label="Recurring event update scope">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>
                    Move <strong>{pendingSeriesChoice.title}</strong> for{' '}
                    <span className="mono">{pendingSeriesChoice.dateKey}</span> only, or all days?
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="icon-btn primary"
                      onClick={() => applyPendingSeriesReschedule('only_day')}
                    >
                      Only This Day
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => applyPendingSeriesReschedule('entire_series')}
                    >
                      Entire Series
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setPendingSeriesChoice(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            <PrepSuggestionsCard
              suggestions={pendingPrepSuggestions}
              onAccept={handleAcceptPrepSuggestions}
              onDismiss={() => setPendingPrepSuggestions([])}
            />
          </>
        }
        onChangeInput={setInputValue}
        onToggleListen={handleToggleListen}
        onCancelListen={handleCancelListen}
        onSubmitCommand={handleCommand}
        onUndo={handleUndo}
        onDismissFeedback={() => setFeedbackText(null)}
      />

      <EventModal
        open={eventModalOpen}
        editingTask={editingTask}
        initialDate={selectedDate}
        initialHour={modalInitialHour}
        defaultReminderMinutes={settings.defaultReminderMinutes}
        onSaveNew={(draft) => {
          const item: TaskItem = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...draft,
            alarmEnabled: true,
            completed: false,
            source: 'local',
            reasoning: draft.recurrenceLabel
              ? `${draft.recurrenceLabel} · Alarm ${draft.reminderMinutes}m prior.`
              : undefined,
          };
          commitTasks((prev) => [...prev, item]);
          setSelectedDate(new Date(item.startIso));
          setFeedbackText(`Added "${item.title}" to your calendar.`);
        }}
        onUpdateExisting={(taskId, patch) => {
          commitTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
          setFeedbackText(`Updated "${patch.title || 'event'}".`);
        }}
        onToggleComplete={handleToggleComplete}
        onShare={(t) => setSharingTask(t)}
        onDuplicateTomorrow={(task) => {
          const nextStart = addDays(new Date(task.startIso), 1);
          const nextEnd = addDays(new Date(task.endIso), 1);
          const clone: TaskItem = {
            ...task,
            id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            startIso: nextStart.toISOString(),
            endIso: nextEnd.toISOString(),
            completed: false,
            completedCount: task.targetCount ? 0 : undefined,
            recurrenceRule: undefined,
            recurrenceLabel: undefined,
            dateOverrides: undefined,
            reasoning: 'Duplicated to next day.',
          };
          commitTasks((prev) => [...prev, clone]);
          setSelectedDate(nextStart);
          setFeedbackText(`Duplicated "${task.title}" to ${format(nextStart, 'EEE, MMM d')}.`);
        }}
        onDelete={handleDeleteTask}
        onClose={() => setEventModalOpen(false)}
      />

      <Suspense fallback={null}>
        {searchOpen && (
          <SearchModal
            open={searchOpen}
            tasks={tasks}
            onSelectTaskDate={(task) => {
              setSelectedDate(new Date(task.startIso));
              setActiveTab('day');
              setFeedbackText(`Jumped to "${task.title}" (${format(new Date(task.startIso), 'EEE, MMM d · HH:mm')}).`);
            }}
            onClose={() => setSearchOpen(false)}
          />
        )}

        {clockOpen && (
          <ClockModal
            open={clockOpen}
            now={now}
            presetMins={pomoPresetMins}
            timerRemainingSec={pomoRemainingSec}
            timerRunning={pomoRunning}
            ambientSound={pomoAmbient}
            onSelectPreset={(mins) => {
              setPomoRunning(false);
              setPomoPresetMins(mins);
              setPomoRemainingSec(mins * 60);
            }}
            onToggleTimer={() => setPomoRunning((r) => !r)}
            onResetTimer={() => {
              setPomoRunning(false);
              setPomoRemainingSec(pomoPresetMins * 60);
            }}
            onChangeAmbientSound={(kind) => setPomoAmbient(kind)}
            onOpenZenMode={() => setZenOpen(true)}
            quickAlarms={quickAlarms}
            onAddQuickAlarm={(time, label, hardAlarm = true) => {
              setQuickAlarms((prev) => [...prev, { id: `qa-${Date.now()}`, time, label, hardAlarm }]);
              setFeedbackText(`${hardAlarm ? 'Hard Math ' : ''}Clock alarm set for ${time} (${label}).`);
            }}
            onRemoveQuickAlarm={(id) => setQuickAlarms((prev) => prev.filter((q) => q.id !== id))}
            onClose={() => setClockOpen(false)}
          />
        )}

        {personalOpen && (
          <PersonalModal
            open={personalOpen}
            tasks={tasks}
            now={now}
            onAddPersonal={({ title, dateStr, kind, alsoAddPrep }) => {
              const start = new Date(`${dateStr}T09:00:00`);
              const end = new Date(`${dateStr}T09:30:00`);
              const labelMap: Record<PersonalKind, string> = {
                birthday: 'Yearly · Birthday',
                anniversary: 'Yearly · Anniversary',
                occasion: 'Yearly · Occasion',
                bill: 'Monthly · Bill',
                renewal: 'Yearly · Renewal',
              };
              const mainItem: TaskItem = {
                id: `pers-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                title,
                startIso: start.toISOString(),
                endIso: end.toISOString(),
                recurrenceRule: kind === 'bill' ? 'RRULE:FREQ=MONTHLY' : 'RRULE:FREQ=YEARLY',
                recurrenceLabel: labelMap[kind],
                reminderMinutes: 1440,
                alarmEnabled: true,
                personalKind: kind,
                completed: false,
                source: 'local',
                category: 'deadline',
                reasoning: `Saved in Personal (${labelMap[kind]}).`,
              };
              const items = [mainItem];
              if (alsoAddPrep) {
                const giftStart = setSeconds(setMinutes(setHours(addDays(startOfDay(start), -4), 18), 0), 0);
                items.push({
                  id: `prep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  title: `Prep / gift for ${title}`,
                  startIso: giftStart.toISOString(),
                  endIso: new Date(giftStart.getTime() + 30 * 60_000).toISOString(),
                  reminderMinutes: 60,
                  alarmEnabled: true,
                  completed: false,
                  source: 'local',
                  category: 'deadline',
                  reasoning: '4 days prior reminder for Personal occasion.',
                });
              }
              commitTasks((prev) => [...prev, ...items]);
              setFeedbackText(`Saved "${title}" to Personal${alsoAddPrep ? ' + 4-day advance reminder' : ''}.`);
            }}
            onDelete={handleDeleteTask}
            onJumpToDate={(d) => {
              setSelectedDate(d);
              setActiveTab('day');
            }}
            onClose={() => setPersonalOpen(false)}
          />
        )}

        {freeSlotsOpen && (
          <FreeSlotsModal
            open={freeSlotsOpen}
            tasks={tasks}
            settings={settings}
            now={now}
            onCopied={(msg) => setFeedbackText(msg)}
            onClose={() => setFreeSlotsOpen(false)}
          />
        )}

        {templatesOpen && (
          <DayTemplateModal
            open={templatesOpen}
            selectedDate={selectedDate}
            templates={allTemplates}
            hasDayTasksToSave={dayScheduledTasks.length > 0}
            onApplyTemplate={(tpl) => {
              const dayStart = startOfDay(selectedDate);
              const created: TaskItem[] = tpl.items.map((item, idx) => {
                const s = setSeconds(setMinutes(setHours(dayStart, item.startHour), item.startMinute), 0);
                const e = new Date(s.getTime() + item.durationMinutes * 60_000);
                return {
                  id: `tpl-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
                  title: item.title,
                  startIso: s.toISOString(),
                  endIso: e.toISOString(),
                  reminderMinutes: settings.defaultReminderMinutes,
                  alarmEnabled: true,
                  isFixed: item.isFixed,
                  hardAlarm: Boolean(settings.enableHardAlarms && item.isFixed),
                  completed: false,
                  source: 'local',
                  category: item.category,
                  reasoning: `Applied from "${tpl.name}" template.`,
                };
              });
              commitTasks((prev) => [...prev, ...created]);
              setActiveTab('day');
              setFeedbackText(`Applied "${tpl.name}" (${created.length} blocks) to ${format(selectedDate, 'MMM d')}.`);
            }}
            onSaveCurrentDayAsTemplate={(name) => {
              const tpl: DayTemplate = {
                id: `custom-${Date.now()}`,
                name,
                description: `Saved from ${format(selectedDate, 'MMM d, yyyy')}`,
                items: dayScheduledTasks.map((t) => {
                  const s = new Date(t.startIso);
                  const e = new Date(t.endIso);
                  return {
                    title: t.title,
                    startHour: s.getHours(),
                    startMinute: s.getMinutes(),
                    durationMinutes: Math.max(15, Math.round((e.getTime() - s.getTime()) / 60_000)),
                    category: t.category,
                    isFixed: t.isFixed,
                  };
                }),
              };
              setCustomTemplates((prev) => [...prev, tpl]);
              setFeedbackText(`Saved "${name}" as a reusable Day Template.`);
            }}
            onDeleteCustomTemplate={(id) => {
              setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
            }}
            onClose={() => setTemplatesOpen(false)}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            tasks={tasks}
            canInstallPwa={Boolean(installPromptEvent)}
            lanSyncActive={lanSyncActive}
            autoSnapshots={autoSnapshots}
            onInstallPwa={async () => {
              if (!installPromptEvent) return;
              await installPromptEvent.prompt();
              setInstallPromptEvent(null);
            }}
            onReplayTour={() => setTourOpen(true)}
            onUpdate={setSettings}
            onImportIcs={handleImportIcs}
            onExportIcs={handleExportIcs}
            onExportVault={handleExportVault}
            onRestoreVault={handleRestoreVault}
            onCreateSnapshotNow={handleCreateSnapshotNow}
            onWipeAllData={handleWipeAllData}
            onOpenAndroidPerms={() => {
              setSettingsOpen(false);
              setAndroidPermsOpen(true);
            }}
            onNotify={(msg) => setFeedbackText(msg)}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {sharingTask && (
          <ShareInviteModal
            task={sharingTask}
            theme={settings.customTheme}
            onNotify={(msg) => setFeedbackText(msg)}
            onClose={() => setSharingTask(null)}
          />
        )}

        {zenOpen && (
          <FocusZenOverlay
            open={zenOpen}
            presetMins={pomoPresetMins}
            remainingSec={pomoRemainingSec}
            running={pomoRunning}
            ambientSound={pomoAmbient}
            focusTasks={tasks.filter((t) => !t.completed)}
            linkedTaskId={zenLinkedTaskId}
            onSelectLinkedTask={setZenLinkedTaskId}
            onToggleRunning={() => setPomoRunning((r) => !r)}
            onReset={() => {
              setPomoRunning(false);
              setPomoRemainingSec(pomoPresetMins * 60);
            }}
            onChangeAmbient={(k) => setPomoAmbient(k)}
            onIncrementLinkedProgress={(id) => handleIncrementProgress(id, 1)}
            onClose={() => setZenOpen(false)}
          />
        )}

        {pendingTriageItems && (
          <VoiceTriageModal
            items={pendingTriageItems}
            onCommit={(drafts) => {
              const created: TaskItem[] = drafts.map((draft, i) => ({
                id: `tri-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
                ...draft,
                completed: false,
                source: 'local',
              }));
              commitTasks((prev) => [...prev, ...created]);
              playUiSound('add', settings.soundFeedback);
              setPendingTriageItems(null);
              if (created.length > 0) {
                setSelectedDate(new Date(created[0].startIso));
              }
              setFeedbackText(`Saved ${created.length} triaged item${created.length === 1 ? '' : 's'} into Cadence.`);
            }}
            onClose={() => setPendingTriageItems(null)}
          />
        )}

        {scanOpen && (
          <TimetableScanModal
            open={scanOpen}
            settings={settings}
            onImportDrafts={(drafts) => {
              const created: TaskItem[] = drafts.map((d, i) => ({
                id: `scan-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
                ...d,
                completed: false,
                source: 'local',
              }));
              commitTasks((prev) => [...prev, ...created]);
              playUiSound('sparkle', settings.soundFeedback);
              if (created.length > 0) {
                setSelectedDate(new Date(created[0].startIso));
              }
              setFeedbackText(`Imported ${created.length} scanned schedule item${created.length === 1 ? '' : 's'}.`);
            }}
            onClose={() => setScanOpen(false)}
          />
        )}

        {pulseOpen && (
          <WeeklyPulseModal
            open={pulseOpen}
            tasks={tasks}
            settings={settings}
            onApplyPeakHours={(peakStart, peakEnd) => {
              setSettings((prev) => ({
                ...prev,
                routineProfile: {
                  ...prev.routineProfile,
                  peakStartHour: peakStart,
                  peakEndHour: peakEnd,
                },
              }));
              setFeedbackText(
                `Updated Peak Focus Hours to ${String(peakStart).padStart(2, '0')}:00–${String(peakEnd).padStart(2, '0')}:00.`
              );
            }}
            onClose={() => setPulseOpen(false)}
          />
        )}

        {paletteOpen && (
          <CommandPaletteModal
            open={paletteOpen}
            tasks={tasks}
            canUndo={undoStack.length > 0}
            onUndo={handleUndo}
            onSelectTask={(task) => openEditEventModal(task)}
            onNavigateView={(view) => setCalendarView(view)}
            onJumpToday={() => {
              setSelectedDate(new Date());
              setActiveTab('day');
            }}
            onOpenVoice={handleToggleListen}
            onOpenScan={() => setScanOpen(true)}
            onOpenPulse={() => setPulseOpen(true)}
            onOpenZen={() => setZenOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onQuickCreate={() => openNewEventModal(selectedDate)}
            onClose={() => setPaletteOpen(false)}
          />
        )}
        {androidPermsOpen && (
          <AndroidPermissionsModal
            open={androidPermsOpen}
            onClose={() => {
              try {
                localStorage.setItem(ANDROID_PERMS_DONE_KEY, '1');
              } catch {
                // ignore
              }
              setAndroidPermsOpen(false);
            }}
          />
        )}
      </Suspense>

      <SpotlightTour
        open={tourOpen && !androidPermsOpen}
        onFinish={() => {
          try {
            localStorage.setItem(TOUR_DONE_KEY, '1');
          } catch {
            // ignore
          }
          setTourOpen(false);
          playUiSound('sparkle', settings.soundFeedback);
          setFeedbackText('You are all set! Tap the mic or explore anytime.');
        }}
        onSkip={() => {
          try {
            localStorage.setItem(TOUR_DONE_KEY, '1');
          } catch {
            // ignore
          }
          setTourOpen(false);
        }}
      />
    </div>
  );
}

export default App;
