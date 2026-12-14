import { addDays, differenceInCalendarDays, format, isSameDay, startOfDay } from 'date-fns';
import { TaskItem } from '../types';

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function occursOnDate(task: TaskItem, targetDate: Date): boolean {
  if (task.isBacklog) return false;
  const key = toDateKey(targetDate);
  const override = task.dateOverrides?.[key];
  if (override?.skipped) return false;

  const start = new Date(task.startIso);
  if (isSameDay(start, targetDate)) return true;

  if (!task.recurrenceRule) return false;

  const targetDay = startOfDay(targetDate);
  const startDay = startOfDay(start);
  const dayDiff = differenceInCalendarDays(targetDay, startDay);
  if (dayDiff < 0) return false;

  const rule = task.recurrenceRule.toUpperCase();
  const countMatch = rule.match(/COUNT=(\d+)/);
  const maxCount = countMatch ? parseInt(countMatch[1], 10) : 30;

  if (rule.includes('FREQ=DAILY')) {
    return dayDiff < maxCount;
  }

  if (rule.includes('FREQ=MONTHLY')) {
    return targetDate.getDate() === start.getDate();
  }

  if (rule.includes('FREQ=YEARLY')) {
    return targetDate.getMonth() === start.getMonth() && targetDate.getDate() === start.getDate();
  }

  if (rule.includes('FREQ=WEEKLY')) {
    const byDayMatch = rule.match(/BYDAY=([A-Z,]+)/);
    const allowedDays = byDayMatch ? byDayMatch[1].split(',') : [DAY_CODES[start.getDay()]];
    const targetCode = DAY_CODES[targetDate.getDay()];
    if (!allowedDays.includes(targetCode)) return false;

    let occurrences = 0;
    for (let i = 0; i <= dayDiff; i++) {
      const d = new Date(startDay.getTime() + i * 86400_000);
      if (allowedDays.includes(DAY_CODES[d.getDay()])) {
        occurrences++;
      }
    }
    return occurrences <= maxCount;
  }

  return false;
}

export function projectTaskToDate(task: TaskItem, targetDate: Date): TaskItem {
  const key = toDateKey(targetDate);
  const override = task.dateOverrides?.[key];
  const origStart = new Date(task.startIso);
  const origEnd = new Date(task.endIso);
  const durationMs = Math.max(15 * 60_000, origEnd.getTime() - origStart.getTime());

  let startIso = task.startIso;
  let endIso = task.endIso;

  if (override?.startIso && override?.endIso) {
    startIso = override.startIso;
    endIso = override.endIso;
  } else if (!isSameDay(origStart, targetDate)) {
    const projectedStart = new Date(targetDate);
    projectedStart.setHours(origStart.getHours(), origStart.getMinutes(), origStart.getSeconds(), 0);
    startIso = projectedStart.toISOString();
    endIso = new Date(projectedStart.getTime() + durationMs).toISOString();
  }

  const completed =
    override?.completed !== undefined
      ? override.completed
      : task.recurrenceRule
        ? false
        : task.completed;

  return {
    ...task,
    startIso,
    endIso,
    completed,
  };
}

export interface HabitChainDot {
  dateKey: string;
  label: string;
  state: 'done' | 'frozen' | 'missed' | 'off';
}

export function getHabitHistoryDots(task: TaskItem, now = new Date(), days = 14): HabitChainDot[] {
  const dots: HabitChainDot[] = [];
  const today = startOfDay(now);
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const key = toDateKey(d);
    const ov = task.dateOverrides?.[key];
    const scheduled = occursOnDate(task, d);
    let state: HabitChainDot['state'] = 'off';
    if (ov?.completed) state = 'done';
    else if (ov?.frozen) state = 'frozen';
    else if (scheduled && i > 0) state = 'missed';
    dots.push({ dateKey: key, label: format(d, 'MMM d'), state });
  }
  return dots;
}

export function computeHabitStreak(task: TaskItem, now = new Date()): number {
  if (!task.recurrenceRule || !task.dateOverrides) return 0;

  let streak = 0;
  let cursor = startOfDay(now);

  // If today is neither completed nor frozen yet, start checking from yesterday
  const todayKey = toDateKey(cursor);
  const todayOv = task.dateOverrides[todayKey];
  if (!todayOv?.completed && !todayOv?.frozen) {
    cursor = addDays(cursor, -1);
  }

  for (let i = 0; i < 90; i++) {
    const key = toDateKey(cursor);
    const ov = task.dateOverrides[key];
    if (ov?.frozen) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (!occursOnDate(task, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (ov?.completed) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  return streak;
}
