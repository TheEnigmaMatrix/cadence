export type TaskCategory = 'focus' | 'routine' | 'personal' | 'deadline';
export type CalendarViewMode = 'month' | 'week' | 'day';
export type PersonalKind = 'birthday' | 'anniversary' | 'bill' | 'renewal' | 'occasion';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface RecurrenceDayOverride {
  startIso?: string;
  endIso?: string;
  completed?: boolean;
  skipped?: boolean;
  frozen?: boolean;
}

export interface TaskAttachment {
  id: string;
  name: string;
  kind: 'image' | 'link';
  url: string;
  addedAtIso: string;
}

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  checklist?: ChecklistItem[];
  startIso: string;
  endIso: string;
  deadlineIso?: string;
  allDay?: boolean;
  recurrenceRule?: string;
  recurrenceLabel?: string;
  /** Per-date (yyyy-MM-dd) exceptions for recurring events without breaking the series */
  dateOverrides?: Record<string, RecurrenceDayOverride>;
  reminderMinutes: number;
  alarmEnabled: boolean;
  /** Pinned / immovable commitment (cannot be shifted by Smart Scheduler) */
  isFixed?: boolean;
  /** Escalating reminders: 60m -> 30m -> 10m -> start time */
  hardAlarm?: boolean;
  /** Saved inside the user's Personal Occasions & Milestones hub */
  personalKind?: PersonalKind;
  /** Unscheduled Flex Queue / Backlog task (doesn't clutter the calendar grid) */
  isBacklog?: boolean;
  /** Optional target count for quantity tasks (e.g. "Solve 5 DSA questions") */
  targetCount?: number;
  completedCount?: number;
  completed: boolean;
  completedAt?: string;
  reasoning?: string;
  emoji?: string;
  location?: string;
  travelBufferMinutes?: number;
  attachments?: TaskAttachment[];
  source: 'local';
  category: TaskCategory;
}

export interface ParsedTaskDraft {
  title: string;
  notes?: string;
  checklist?: ChecklistItem[];
  startIso: string;
  endIso: string;
  deadlineIso?: string;
  allDay?: boolean;
  recurrenceRule?: string;
  recurrenceLabel?: string;
  reminderMinutes: number;
  alarmEnabled: boolean;
  isFixed?: boolean;
  hardAlarm?: boolean;
  personalKind?: PersonalKind;
  isBacklog?: boolean;
  targetCount?: number;
  completedCount?: number;
  emoji?: string;
  location?: string;
  travelBufferMinutes?: number;
  reasoning: string;
  category: TaskCategory;
}

export type CommandIntent =
  | 'create'
  | 'complete'
  | 'progress'
  | 'skip_today'
  | 'clear_completed'
  | 'delete'
  | 'reschedule'
  | 'ripple_shift'
  | 'query';

export interface ParsedCommand {
  intent: CommandIntent;
  tasks?: ParsedTaskDraft[];
  suggestedPrepTasks?: ParsedTaskDraft[];
  /** Additional sequential actions when user issues a compound multi-intent command */
  actions?: ParsedCommand[];
  /** When AI detects a birthday/anniversary/occasion, ask user before saving to Personal */
  triageItems?: VoiceTriageItem[];
  personalPromptCandidate?: {
    taskIndex: number;
    kind: PersonalKind;
    title: string;
  };
  targetTaskId?: string;
  targetQuery?: string;
  progressDelta?: number;
  overrideOnlyToday?: boolean;
  newStartIso?: string;
  newEndIso?: string;
  shiftMinutes?: number;
  spokenReply: string;
  engine: 'gemini' | 'local';
}

export interface VoiceTriageItem {
  id: string;
  bucket: 'calendar' | 'flex' | 'personal';
  selected: boolean;
  draft: ParsedTaskDraft;
}

export interface EnergyInsight {
  summary: string;
  recommendedPeakStart: number;
  recommendedPeakEnd: number;
  completionRate: number;
  sampleSize: number;
}

export type AlarmTone = 'chime' | 'pulse' | 'bell';

export interface RoutineProfile {
  wakeTime: string;
  workStartTime: string;
  workEndTime: string;
  peakStartHour: number;
  peakEndHour: number;
  sleepTime: string;
  personalNotes: string;
}

export type ThemePresetId =
  | 'warm-paper'
  | 'sakura-hearts'
  | 'winter-snow'
  | 'starry-night'
  | 'botanical-sage'
  | 'anime-twilight'
  | 'minecraft-craft'
  | 'custom';

export type ThemeEffect = 'none' | 'hearts' | 'snowflakes' | 'stars' | 'leaves' | 'blossoms' | 'blocks';

export interface CustomThemeConfig {
  canvas: string;
  surface: string;
  accent: string;
  text: string;
  radius: 'sharp' | 'balanced' | 'soft';
  fontStyle: 'editorial' | 'clean';
  effect: ThemeEffect;
  backgroundImage?: string;
  backgroundBlur?: number;
  backgroundDim?: number;
}

export interface CategoryColors {
  deadline: string;
  focus: string;
  routine: string;
  personal: string;
}

export interface AppSettings {
  geminiApiKey: string;
  defaultReminderMinutes: number;
  voiceConfirmation: boolean;
  soundFeedback: boolean;
  alarmTone: AlarmTone;
  theme: 'light' | 'dark';
  themePreset: ThemePresetId;
  customTheme: CustomThemeConfig;
  categoryColors: CategoryColors;
  country: 'IN' | 'US' | 'GLOBAL';
  enableMorningBriefing: boolean;
  enableSmartPrepSuggestions: boolean;
  enableSmartScheduler: boolean;
  enableOverdueRollover: boolean;
  enableHabitStreaks: boolean;
  enableHardAlarms: boolean;
  enableBacklogNudges: boolean;
  defaultCalendarView: CalendarViewMode;
  dayStartHour: number;
  dayEndHour: number;
  routineProfile: RoutineProfile;
}

export interface QuickAlarmItem {
  id: string;
  time: string;
  label: string;
  hardAlarm?: boolean;
}

export interface ActiveAlarm {
  id: string;
  taskId: string;
  title: string;
  kind: 'pre_deadline' | 'start_time' | 'hard_escalation' | 'clock_alarm';
  scheduledForIso: string;
  deadlineIso?: string;
  minutesBefore?: number;
  isHard?: boolean;
}

export interface DayTemplate {
  id: string;
  name: string;
  description: string;
  items: Array<{
    title: string;
    startHour: number;
    startMinute: number;
    durationMinutes: number;
    category: TaskCategory;
    isFixed?: boolean;
  }>;
}
