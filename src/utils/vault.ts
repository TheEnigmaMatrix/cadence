import { format } from 'date-fns';
import { AppSettings, DayTemplate, QuickAlarmItem, TaskItem } from '../types';
import { downloadTextFile } from './ics';
import {
  clampSafeText,
  redactSecretsFromSettings,
  sanitizeTaskAttachments,
  stripDangerousKeys,
} from './security';

export const AUTO_SNAPSHOTS_KEY = 'cadence.autoSnapshots.v1';
const MAX_VAULT_TEXT_CHARS = 10_000_000;
const MAX_TASKS_IMPORT = 2000;

export interface CadenceVault {
  format: 'cadence-vault';
  version: 1;
  exportedAtIso: string;
  tasks: TaskItem[];
  settings?: AppSettings;
  customTemplates?: DayTemplate[];
  quickAlarms?: QuickAlarmItem[];
}

export interface AutoSnapshotEntry {
  id: string;
  savedAtIso: string;
  taskCount: number;
  summaryLabel: string;
  vault: CadenceVault;
}

export function sanitizeTaskArray(rawTasks: unknown): TaskItem[] | null {
  if (!Array.isArray(rawTasks)) return null;
  return rawTasks
    .slice(0, MAX_TASKS_IMPORT)
    .map((raw) => stripDangerousKeys(raw))
    .filter(
      (t): t is Partial<TaskItem> & { id: string; title: string; startIso: string } =>
        Boolean(
          t &&
            typeof t === 'object' &&
            'id' in t &&
            'title' in t &&
            'startIso' in t &&
            typeof (t as TaskItem).id === 'string' &&
            typeof (t as TaskItem).title === 'string' &&
            typeof (t as TaskItem).startIso === 'string' &&
            !Number.isNaN(Date.parse((t as TaskItem).startIso))
        )
    )
    .map((t) => ({
      ...t,
      id: clampSafeText(t.id, 80),
      title: clampSafeText(t.title, 240),
      notes: t.notes ? clampSafeText(t.notes, 2000) : undefined,
      location: t.location ? clampSafeText(t.location, 140) : undefined,
      emoji: t.emoji ? clampSafeText(t.emoji, 12) : undefined,
      attachments: sanitizeTaskAttachments(t.attachments),
      endIso:
        t.endIso && !Number.isNaN(Date.parse(t.endIso))
          ? t.endIso
          : new Date(Date.parse(t.startIso) + 45 * 60_000).toISOString(),
      reminderMinutes: typeof t.reminderMinutes === 'number' ? t.reminderMinutes : 15,
      alarmEnabled: t.alarmEnabled ?? true,
      completed: Boolean(t.completed),
      source: 'local' as const,
      category: t.category || 'personal',
    }));
}

export function buildVaultPayload(
  data: {
    tasks: TaskItem[];
    settings?: AppSettings;
    customTemplates?: DayTemplate[];
    quickAlarms?: QuickAlarmItem[];
  },
  options: { includeApiKey?: boolean } = {}
): CadenceVault {
  return {
    format: 'cadence-vault',
    version: 1,
    exportedAtIso: new Date().toISOString(),
    tasks: data.tasks,
    settings: redactSecretsFromSettings(data.settings, Boolean(options.includeApiKey)),
    customTemplates: data.customTemplates,
    quickAlarms: data.quickAlarms,
  };
}

export function parseAndValidateVaultJson(rawText: string): CadenceVault {
  if (typeof rawText !== 'string' || rawText.length > MAX_VAULT_TEXT_CHARS) {
    throw new Error('Vault file exceeds maximum supported size.');
  }
  let parsed: unknown;
  try {
    parsed = stripDangerousKeys(JSON.parse(rawText));
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid vault file structure.');
  }

  const obj = parsed as Partial<CadenceVault>;
  const sanitized = sanitizeTaskArray(obj.tasks);
  if (sanitized === null) {
    throw new Error('Vault file does not contain a valid tasks array.');
  }

  return {
    format: 'cadence-vault',
    version: 1,
    exportedAtIso:
      typeof obj.exportedAtIso === 'string' && !Number.isNaN(Date.parse(obj.exportedAtIso))
        ? obj.exportedAtIso
        : new Date().toISOString(),
    tasks: sanitized,
    settings:
      obj.settings && typeof obj.settings === 'object'
        ? redactSecretsFromSettings(obj.settings, Boolean(obj.settings.geminiApiKey))
        : undefined,
    customTemplates: Array.isArray(obj.customTemplates) ? obj.customTemplates.slice(0, 60) : undefined,
    quickAlarms: Array.isArray(obj.quickAlarms) ? obj.quickAlarms.slice(0, 60) : undefined,
  };
}

export function exportVaultToFile(vault: CadenceVault): void {
  const stamp = format(new Date(), 'yyyy-MM-dd');
  downloadTextFile(`cadence-backup-${stamp}.cadence.json`, JSON.stringify(vault, null, 2), 'application/json;charset=utf-8');
}

export function loadAutoSnapshots(): AutoSnapshotEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(AUTO_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAutoSnapshot(
  vault: CadenceVault,
  force = false
): AutoSnapshotEntry[] {
  const existing = loadAutoSnapshots();
  const nowMs = Date.now();
  const latest = existing[0];

  if (!force && latest) {
    const elapsedMs = nowMs - Date.parse(latest.savedAtIso);
    const sameSignature =
      latest.taskCount === vault.tasks.length &&
      elapsedMs < 3 * 60_000;
    if (sameSignature) return existing;
  }

  const pending = vault.tasks.filter((t) => !t.completed).length;
  const done = vault.tasks.length - pending;
  const entry: AutoSnapshotEntry = {
    id: `snap-${nowMs}`,
    savedAtIso: new Date(nowMs).toISOString(),
    taskCount: vault.tasks.length,
    summaryLabel: `${pending} active · ${done} done`,
    vault,
  };

  const next = [entry, ...existing].slice(0, 3);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTO_SNAPSHOTS_KEY, JSON.stringify(next));
    }
  } catch {
    // fallback if custom wallpaper inflates snapshot past quota: retry without backgroundImage
    if (entry.vault.settings?.customTheme?.backgroundImage) {
      const trimmed: AutoSnapshotEntry = {
        ...entry,
        vault: {
          ...entry.vault,
          settings: {
            ...entry.vault.settings,
            customTheme: { ...entry.vault.settings.customTheme, backgroundImage: undefined },
          },
        },
      };
      const compact = [trimmed, ...existing].slice(0, 3);
      try {
        localStorage.setItem(AUTO_SNAPSHOTS_KEY, JSON.stringify(compact));
        return compact;
      } catch {
        return existing;
      }
    }
    return existing;
  }
  return next;
}
