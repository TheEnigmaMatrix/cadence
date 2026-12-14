import { addDays, format, startOfDay } from 'date-fns';
import { AppSettings, EnergyInsight, TaskCategory, TaskItem } from '../types';
import { computeHabitStreak, occursOnDate, projectTaskToDate, toDateKey } from './recurrence';

function parseTimeToMins(hhmm: string, fallbackHours: number): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallbackHours * 60;
  return h * 60 + m;
}

function formatMins(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeFreeSlotsText(
  tasks: TaskItem[],
  settings: AppSettings,
  now = new Date(),
  daysCount = 5
): { text: string; lines: Array<{ dayLabel: string; slots: string[] }> } {
  const wakeMins = parseTimeToMins(settings.routineProfile.wakeTime, 8);
  const sleepMins = parseTimeToMins(settings.routineProfile.sleepTime, 22);
  const lines: Array<{ dayLabel: string; slots: string[] }> = [];

  for (let offset = 0; offset < daysCount; offset++) {
    const day = addDays(startOfDay(now), offset);
    const dayStartMs = day.getTime();
    let minStart = wakeMins;
    if (offset === 0) {
      const nowMins = now.getHours() * 60 + now.getMinutes();
      minStart = Math.max(wakeMins, Math.ceil(nowMins / 15) * 15);
    }

    if (minStart + 45 > sleepMins) continue;

    const busy = tasks
      .filter((t) => !t.completed && occursOnDate(t, day))
      .map((t) => projectTaskToDate(t, day))
      .map((t) => {
        const s = new Date(t.startIso);
        const e = new Date(t.endIso);
        const sMins = Math.max(minStart, Math.round((s.getTime() - dayStartMs) / 60_000));
        const eMins = Math.min(sleepMins, Math.round((e.getTime() - dayStartMs) / 60_000));
        return { s: sMins, e: eMins };
      })
      .filter((b) => b.e > b.s)
      .sort((a, b) => a.s - b.s);

    const slots: string[] = [];
    let cursor = minStart;
    for (const block of busy) {
      if (block.s - cursor >= 45) {
        slots.push(`${formatMins(cursor)}–${formatMins(block.s)}`);
      }
      cursor = Math.max(cursor, block.e);
    }
    if (sleepMins - cursor >= 45) {
      slots.push(`${formatMins(cursor)}–${formatMins(sleepMins)}`);
    }

    if (slots.length > 0) {
      lines.push({
        dayLabel: offset === 0 ? `Today (${format(day, 'MMM d')})` : format(day, 'EEE, MMM d'),
        slots,
      });
    }
  }

  const text =
    lines.length === 0
      ? 'No open 45+ min slots found in the next 5 days.'
      : `My free slots:\n${lines.map((l) => `• ${l.dayLabel}: ${l.slots.join(', ')}`).join('\n')}`;

  return { text, lines };
}

export function applyRunningLateRipple(
  tasks: TaskItem[],
  shiftMinutes: number,
  now = new Date()
): { nextTasks: TaskItem[]; movedCount: number } {
  const todayKey = toDateKey(now);
  const nowMs = now.getTime();
  const shiftMs = shiftMinutes * 60_000;

  // Fixed anchors today that cannot be overlapped
  const fixedIntervals = tasks
    .filter((t) => !t.completed && t.isFixed && occursOnDate(t, now))
    .map((t) => projectTaskToDate(t, now))
    .map((t) => ({
      s: new Date(t.startIso).getTime(),
      e: new Date(t.endIso).getTime(),
    }))
    .sort((a, b) => a.s - b.s);

  const findConflictFreeWindow = (desiredStartMs: number, durationMs: number): { s: number; e: number } => {
    let candStart = desiredStartMs;
    for (const fixed of fixedIntervals) {
      const candEnd = candStart + durationMs;
      if (candStart < fixed.e && candEnd > fixed.s) {
        candStart = fixed.e + 10 * 60_000;
      }
    }
    return { s: candStart, e: candStart + durationMs };
  };

  let movedCount = 0;

  const nextTasks = tasks.map((task) => {
    if (task.completed || task.isFixed || !occursOnDate(task, now)) return task;
    const projected = projectTaskToDate(task, now);
    if (projected.completed) return task;

    const origStartMs = new Date(projected.startIso).getTime();
    const origEndMs = new Date(projected.endIso).getTime();
    if (origEndMs < nowMs - 15 * 60_000) return task;

    const durMs = Math.max(15 * 60_000, origEndMs - origStartMs);
    const shifted = findConflictFreeWindow(origStartMs + shiftMs, durMs);
    const newStartIso = new Date(shifted.s).toISOString();
    const newEndIso = new Date(shifted.e).toISOString();
    movedCount += 1;

    if (task.recurrenceRule) {
      const prevOverrides = task.dateOverrides || {};
      return {
        ...task,
        dateOverrides: {
          ...prevOverrides,
          [todayKey]: {
            ...(prevOverrides[todayKey] || {}),
            startIso: newStartIso,
            endIso: newEndIso,
          },
        },
      };
    }

    return {
      ...task,
      startIso: newStartIso,
      endIso: newEndIso,
    };
  });

  return { nextTasks, movedCount };
}

export function findOverlappingTaskIds(tasks: TaskItem[], date: Date): Set<string> {
  const dayTasks = tasks
    .filter((t) => !t.completed && !t.allDay && occursOnDate(t, date))
    .map((t) => projectTaskToDate(t, date))
    .filter((t) => !t.completed)
    .map((t) => ({
      id: t.id,
      s: new Date(t.startIso).getTime(),
      e: new Date(t.endIso).getTime(),
    }))
    .sort((a, b) => a.s - b.s);

  const overlapping = new Set<string>();
  for (let i = 0; i < dayTasks.length; i++) {
    for (let j = i + 1; j < dayTasks.length; j++) {
      if (dayTasks[j].s < dayTasks[i].e) {
        overlapping.add(dayTasks[i].id);
        overlapping.add(dayTasks[j].id);
      } else {
        break;
      }
    }
  }
  return overlapping;
}

export interface FreeWindowNudge {
  freeMinutes: number;
  freeUntilLabel: string;
  candidate: TaskItem;
}

export function findCurrentFreeWindowNudge(
  tasks: TaskItem[],
  settings: AppSettings,
  now = new Date()
): FreeWindowNudge | null {
  if (!settings.enableBacklogNudges) return null;

  const wakeMins = parseTimeToMins(settings.routineProfile.wakeTime, 8);
  const sleepMins = parseTimeToMins(settings.routineProfile.sleepTime, 22);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  if (nowMins < wakeMins || nowMins >= sleepMins - 20) return null;

  const dayStartMs = startOfDay(now).getTime();
  const nowMs = now.getTime();

  const todayBlocks = tasks
    .filter((t) => !t.isBacklog && !t.completed && occursOnDate(t, now))
    .map((t) => projectTaskToDate(t, now))
    .filter((t) => !t.completed)
    .map((t) => ({
      s: new Date(t.startIso).getTime(),
      e: new Date(t.endIso).getTime(),
    }))
    .sort((a, b) => a.s - b.s);

  // If currently busy inside a scheduled block, don't nudge
  const busyNow = todayBlocks.some((b) => nowMs >= b.s && nowMs < b.e);
  if (busyNow) return null;

  const nextBlock = todayBlocks.find((b) => b.s > nowMs);
  const sleepMs = dayStartMs + sleepMins * 60_000;
  const freeUntilMs = nextBlock ? Math.min(nextBlock.s, sleepMs) : sleepMs;
  const freeMinutes = Math.round((freeUntilMs - nowMs) / 60_000);

  if (freeMinutes < 25) return null;

  // Prefer backlog tasks targeted for today (or earlier), otherwise any pending backlog task
  const todayKey = toDateKey(now);
  const backlogCandidates = tasks
    .filter((t) => t.isBacklog && !t.completed)
    .sort((a, b) => {
      const aToday = a.startIso.startsWith(todayKey) ? 0 : 1;
      const bToday = b.startIso.startsWith(todayKey) ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      return new Date(a.startIso).getTime() - new Date(b.startIso).getTime();
    });

  if (backlogCandidates.length === 0) return null;

  return {
    freeMinutes,
    freeUntilLabel: format(new Date(freeUntilMs), 'HH:mm'),
    candidate: backlogCandidates[0],
  };
}

export interface DayWorkloadInfo {
  scheduledHours: number;
  availableHours: number;
  ratio: number;
  overloaded: boolean;
}

export function computeDayWorkload(
  tasks: TaskItem[],
  settings: AppSettings,
  date: Date
): DayWorkloadInfo {
  const wakeMins = parseTimeToMins(settings.routineProfile.wakeTime, 8);
  const sleepMins = parseTimeToMins(settings.routineProfile.sleepTime, 22);
  const availableMins = Math.max(120, sleepMins - wakeMins);

  const scheduledMins = tasks
    .filter((t) => !t.isBacklog && !t.completed && occursOnDate(t, date))
    .map((t) => projectTaskToDate(t, date))
    .filter((t) => !t.completed)
    .reduce((sum, t) => {
      const dur = Math.max(15, Math.round((new Date(t.endIso).getTime() - new Date(t.startIso).getTime()) / 60_000));
      return sum + dur;
    }, 0);

  const ratio = scheduledMins / availableMins;
  return {
    scheduledHours: Math.round((scheduledMins / 60) * 10) / 10,
    availableHours: Math.round((availableMins / 60) * 10) / 10,
    ratio,
    overloaded: ratio >= 0.78,
  };
}

export interface WeeklySummary {
  totalPlanned: number;
  totalDone: number;
  completionRate: number;
  categoryHours: Record<TaskCategory, number>;
  travelHours: number;
  bestStreak: number;
  bestStreakTitle: string;
}

export function computeWeeklySummary(tasks: TaskItem[], now = new Date()): WeeklySummary {
  const categoryMins: Record<TaskCategory, number> = {
    focus: 0,
    routine: 0,
    personal: 0,
    deadline: 0,
  };
  let travelMins = 0;
  let totalPlanned = 0;
  let totalDone = 0;

  for (let offset = -6; offset <= 0; offset++) {
    const day = addDays(startOfDay(now), offset);
    const dayItems = tasks
      .filter((t) => !t.isBacklog && occursOnDate(t, day))
      .map((t) => projectTaskToDate(t, day));

    for (const item of dayItems) {
      totalPlanned += 1;
      if (item.completed) totalDone += 1;
      const dur = Math.max(
        15,
        Math.round((new Date(item.endIso).getTime() - new Date(item.startIso).getTime()) / 60_000)
      );
      categoryMins[item.category] += dur;
      if (item.travelBufferMinutes) travelMins += item.travelBufferMinutes;
    }
  }

  let bestStreak = 0;
  let bestStreakTitle = '';
  for (const t of tasks) {
    if (!t.recurrenceRule) continue;
    const s = computeHabitStreak(t, now);
    if (s > bestStreak) {
      bestStreak = s;
      bestStreakTitle = t.title;
    }
  }

  return {
    totalPlanned,
    totalDone,
    completionRate: totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0,
    categoryHours: {
      focus: Math.round((categoryMins.focus / 60) * 10) / 10,
      routine: Math.round((categoryMins.routine / 60) * 10) / 10,
      personal: Math.round((categoryMins.personal / 60) * 10) / 10,
      deadline: Math.round((categoryMins.deadline / 60) * 10) / 10,
    },
    travelHours: Math.round((travelMins / 60) * 10) / 10,
    bestStreak,
    bestStreakTitle,
  };
}

export function analyzeEnergyPatterns(
  tasks: TaskItem[],
  settings: AppSettings,
  now = new Date()
): EnergyInsight | null {
  const buckets = [
    { label: 'Morning', start: 7, end: 11, done: 0, total: 0 },
    { label: 'Afternoon', start: 12, end: 16, done: 0, total: 0 },
    { label: 'Evening', start: 18, end: 22, done: 0, total: 0 },
  ];

  const todayEndMs = startOfDay(addDays(now, 1)).getTime();
  const windowStartMs = startOfDay(addDays(now, -13)).getTime();
  let sampleSize = 0;

  for (const t of tasks) {
    if (t.isBacklog) continue;
    const ms = new Date(t.startIso).getTime();
    if (ms < windowStartMs || ms > todayEndMs) continue;
    const hr = new Date(ms).getHours();
    const bucket = buckets.find((b) => hr >= b.start && hr <= b.end);
    if (!bucket) continue;
    bucket.total += 1;
    if (t.completed) bucket.done += 1;
    sampleSize += 1;
  }

  const eligible = buckets
    .filter((b) => b.total >= 2)
    .map((b) => ({ ...b, rate: Math.round((b.done / b.total) * 100) }))
    .sort((a, b) => b.rate - a.rate || b.done - a.done);

  if (eligible.length === 0) return null;
  const best = eligible[0];
  if (best.rate < 50) return null;
  if (Math.abs(best.start - settings.routineProfile.peakStartHour) < 2) return null;

  return {
    summary: `You finish ${best.rate}% of ${best.label.toLowerCase()} tasks (${best.done}/${best.total}). Shift your Peak Focus Window to ${String(best.start).padStart(2, '0')}:00–${String(best.end).padStart(2, '0')}:00?`,
    recommendedPeakStart: best.start,
    recommendedPeakEnd: best.end,
    completionRate: best.rate,
    sampleSize,
  };
}
