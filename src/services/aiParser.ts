import { addDays, format, isSameDay, setHours, setMinutes, setSeconds, startOfDay } from 'date-fns';
import { AppSettings, ChecklistItem, CommandIntent, ParsedCommand, ParsedTaskDraft, PersonalKind, QuickAlarmItem, TaskCategory, TaskItem } from '../types';
import { clampSafeText, stripDangerousKeys } from '../utils/security';
import { callGeminiWithFallback, hasAiCapability } from './aiEndpoint';

interface HolidayDef {
  keywords: string[];
  label: string;
  month: number;
  day: number;
  countries: Array<'IN' | 'US' | 'GLOBAL'>;
}

const HOLIDAYS: HolidayDef[] = [
  { keywords: ['independence day'], label: 'Independence Day (India)', month: 8, day: 15, countries: ['IN', 'GLOBAL'] },
  { keywords: ['independence day'], label: 'Independence Day (US)', month: 7, day: 4, countries: ['US'] },
  { keywords: ['republic day'], label: 'Republic Day', month: 1, day: 26, countries: ['IN', 'GLOBAL'] },
  { keywords: ['gandhi jayanti'], label: 'Gandhi Jayanti', month: 10, day: 2, countries: ['IN', 'GLOBAL'] },
  { keywords: ['christmas', 'xmas'], label: 'Christmas', month: 12, day: 25, countries: ['IN', 'US', 'GLOBAL'] },
  { keywords: ['new year', "new year's"], label: "New Year's Day", month: 1, day: 1, countries: ['IN', 'US', 'GLOBAL'] },
  { keywords: ['valentine', "valentine's day"], label: "Valentine's Day", month: 2, day: 14, countries: ['IN', 'US', 'GLOBAL'] },
  { keywords: ['teacher day', "teacher's day", "teachers' day"], label: "Teachers' Day", month: 9, day: 5, countries: ['IN', 'GLOBAL'] },
  { keywords: ['children day', "children's day"], label: "Children's Day", month: 11, day: 14, countries: ['IN', 'GLOBAL'] },
  { keywords: ['halloween'], label: 'Halloween', month: 10, day: 31, countries: ['IN', 'US', 'GLOBAL'] },
];

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fourteen: 14,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
};

function parseCountToken(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'a' || cleaned === 'an') return 1;
  if (/^\d+$/.test(cleaned)) return parseInt(cleaned, 10);
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) return parseFloat(cleaned);
  return WORD_NUMBERS[cleaned] ?? null;
}

function nextOccurrenceOfMonthDay(now: Date, month: number, day: number): Date {
  const candidate = new Date(now.getFullYear(), month - 1, day, 9, 0, 0, 0);
  if (candidate.getTime() < startOfDay(now).getTime()) {
    return new Date(now.getFullYear() + 1, month - 1, day, 9, 0, 0, 0);
  }
  return candidate;
}

function formatLocalIsoWithOffset(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const offH = pad(Math.floor(absMin / 60));
  const offM = pad(absMin % 60);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${offH}:${offM}`;
}

function wantsMathHardAlarm(raw: string): boolean {
  const lower = raw.toLowerCase();
  if (/\b(hard\s*alarm|force\s*wake|no\s*snooze|math\s*unlock)\b/i.test(lower)) return true;
  const hasMathCue = /\b(math|maths|puzzle|equation|calculation)\b/i.test(lower);
  const hasAlarmCue = /\b(alarm|alarms|wake\s*(?:me|up)|ring|with\s+math)\b/i.test(lower);
  return hasMathCue && hasAlarmCue;
}

function isPureAlarmPhrase(raw: string): boolean {
  return /\b(alarm|alarms|wake\s*(?:me|up))\b/i.test(raw);
}

function splitMultiCommandClauses(input: string): string[] {
  const firstPass = input
    .split(/(?:\s*[;,]\s*(?:and\s+)?|\s+(?:and\s+then|then)\s+|\s*&\s*)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const expanded: string[] = [];
  for (const part of firstPass) {
    const andParts = part.split(/\s+and\s+/i).map((s) => s.trim()).filter(Boolean);
    if (andParts.length >= 2) {
      const timedOrActionCount = andParts.filter(
        (seg) =>
          extractTime(seg) !== null ||
          extractRelativeOffsetMs(seg) !== null ||
          /^(?:set|put|add|create|remind|schedule|wake|go|study|call|buy|pick|meet)\b/i.test(seg)
      ).length;
      if (timedOrActionCount >= 2) {
        expanded.push(...andParts);
        continue;
      }
    }
    expanded.push(part);
  }
  return expanded.filter((s) => s.length >= 2);
}

function cleanAlarmMathNoise(raw: string): string {
  return raw
    .replace(/\bwith\s+(?:a\s+)?(?:math|maths)\s*(?:problems?|questions?|puzzles?|challenge)?\b/gi, '')
    .replace(/\b(?:hard\s*alarm|no\s*snooze|force\s*wake)\b/gi, '')
    .replace(/\b(?:put|set|an?)\s+alarms?\s*(?:for|at)?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const TZ_OFFSETS_MIN: Record<string, number> = {
  UTC: 0,
  GMT: 0,
  EST: -300,
  EDT: -240,
  CST: -360,
  CDT: -300,
  MST: -420,
  MDT: -360,
  PST: -480,
  PDT: -420,
  BST: 60,
  CET: 60,
  CEST: 120,
  IST: 330,
  SGT: 480,
  JST: 540,
  AEST: 600,
};

function extractTimezoneOffsetMinutes(input: string): { code: string; offsetMins: number } | null {
  const m = input.match(/\b(UTC|GMT|EST|EDT|CST|CDT|MST|MDT|PST|PDT|BST|CET|CEST|IST|SGT|JST|AEST)\b/i);
  if (!m) return null;
  const code = m[1].toUpperCase();
  const offsetMins = TZ_OFFSETS_MIN[code];
  return offsetMins !== undefined ? { code, offsetMins } : null;
}

function extractTime(input: string): { hour: number; minute: number } | null {
  if (/\bnoon\b/i.test(input)) return { hour: 12, minute: 0 };
  if (/\bmidnight\b/i.test(input)) return { hour: 23, minute: 55 };

  const match = input.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  if (match) {
    let hour = parseInt(match[1], 10);
    const minute = match[2] ? parseInt(match[2], 10) : 0;
    const meridiem = match[3].replace(/\./g, '').toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    return { hour, minute };
  }

  const military = input.match(/\b(?:(?:at|@)\s*)?([01]?\d|2[0-3]):([0-5]\d)\b/i);
  if (military) {
    return { hour: parseInt(military[1], 10), minute: parseInt(military[2], 10) };
  }

  if (/\bmorning\b/i.test(input)) return { hour: 8, minute: 30 };
  if (/\bafternoon\b/i.test(input)) return { hour: 14, minute: 30 };
  if (/\bevening\b/i.test(input)) return { hour: 18, minute: 30 };
  if (/\btonight\b|\bnight\b/i.test(input)) return { hour: 20, minute: 0 };
  return null;
}

function extractRelativeOffsetMs(input: string): number | null {
  if (/\b(?:in|after)\s+(?:an?\s+)?half\s+(?:an?\s+)?hour\b/i.test(input) || /\bhalf\s+(?:an?\s+)?hour\s+from\s+now\b/i.test(input)) {
    return 30 * 60_000;
  }
  const lead = input.match(/\b(?:in|after)\s+([a-z0-9.]+)\s+(hours?|hrs?|hr|minutes?|mins?|min)\b/i);
  if (lead) {
    const qty = parseCountToken(lead[1]);
    if (qty && qty > 0) {
      return Math.round((lead[2].toLowerCase().startsWith('h') ? qty * 60 : qty) * 60_000);
    }
  }
  const fromNow = input.match(/\b([a-z0-9.]+)\s+(hours?|hrs?|hr|minutes?|mins?|min)\s+from\s+now\b/i);
  if (fromNow) {
    const qty = parseCountToken(fromNow[1]);
    if (qty && qty > 0) {
      return Math.round((fromNow[2].toLowerCase().startsWith('h') ? qty * 60 : qty) * 60_000);
    }
  }
  const hasExplicitDay = /\b(tomorrow|day after tomorrow|next\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(input);
  const isAlarmOrNap = /\b(alarm|wake\s*me|power\s*nap|nap|timer|countdown)\b/i.test(input);
  if (isAlarmOrNap && !hasExplicitDay && extractTime(input) === null) {
    const napMatch = input.match(/\b([a-z0-9.]+)[-\s]+(hours?|hrs?|hr|minutes?|mins?|min)\b/i);
    if (napMatch) {
      const qty = parseCountToken(napMatch[1]);
      if (qty && qty > 0) {
        return Math.round((napMatch[2].toLowerCase().startsWith('h') ? qty * 60 : qty) * 60_000);
      }
    }
  }
  return null;
}

const WEEKDAY_SPECS = [
  { code: 'SU', short: 'Sun', index: 0, regex: /\b(?:sun|sunday)s?\b/i },
  { code: 'MO', short: 'Mon', index: 1, regex: /\b(?:mon|monday)s?\b/i },
  { code: 'TU', short: 'Tue', index: 2, regex: /\b(?:tue|tues|tuesday)s?\b/i },
  { code: 'WE', short: 'Wed', index: 3, regex: /\b(?:wed|wednesday)s?\b/i },
  { code: 'TH', short: 'Thu', index: 4, regex: /\b(?:thu|thur|thurs|thursday)s?\b/i },
  { code: 'FR', short: 'Fri', index: 5, regex: /\b(?:fri|friday)s?\b/i },
  { code: 'SA', short: 'Sat', index: 6, regex: /\b(?:sat|saturday)s?\b/i },
];

function extractMultiWeekdayRecurrence(
  input: string
): { byday: string[]; dayIndices: number[]; label: string } | null {
  const matched = WEEKDAY_SPECS.filter((w) => w.regex.test(input));
  const hasEvery = /\bevery\b/i.test(input);
  if (matched.length === 0) return null;
  if (matched.length === 1 && !hasEvery) return null;
  const ordered = [...matched].sort((a, b) => a.index - b.index);
  return {
    byday: ordered.map((w) => w.code),
    dayIndices: ordered.map((w) => w.index),
    label: `Every ${ordered.map((w) => w.short).join(', ')}`,
  };
}

function extractDurationMinutes(input: string, fallback = 45): number {
  const hrMatch = input.match(/\bfor\s+([a-z0-9]+)\s+hours?\b/i);
  if (hrMatch) {
    const qty = parseCountToken(hrMatch[1]);
    if (qty) return qty * 60;
  }
  const minMatch = input.match(/\bfor\s+(\d+)\s+(?:min|mins|minutes)\b/i);
  if (minMatch) return Math.max(15, parseInt(minMatch[1], 10));
  return fallback;
}

function extractWeekdayTarget(input: string, now: Date): Date | null {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let i = 0; i < days.length; i++) {
    const regex = new RegExp(`\\b(?:next\\s+|this\\s+)?${days[i]}\\b`, 'i');
    if (regex.test(input)) {
      const currentDay = now.getDay();
      let diff = (i - currentDay + 7) % 7;
      if (diff === 0 || /\bnext\b/i.test(input)) {
        if (diff === 0) diff = 7;
      }
      return addDays(startOfDay(now), diff);
    }
  }
  return null;
}

function extractExplicitDate(input: string, now: Date): Date | null {
  const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december',
  ];
  const shortMonths = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  const isoMatch = input.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  for (let m = 0; m < 12; m++) {
    const full = months[m];
    const abbr = shortMonths[m];
    const r1 = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${full}|${abbr})\\b`, 'i');
    const r2 = new RegExp(`\\b(?:${full}|${abbr})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i');
    const match = input.match(r1) || input.match(r2);
    if (match) {
      const day = parseInt(match[1], 10);
      if (day >= 1 && day <= 31) {
        return nextOccurrenceOfMonthDay(now, m + 1, day);
      }
    }
  }
  return null;
}

function findBestMatchingTask(query: string, tasks: TaskItem[]): TaskItem | null {
  const stopWords = new Set([
    'i', 'have', 'finished', 'completed', 'done', 'with', 'the', 'my', 'a', 'an', 'to', 'task',
    'mark', 'as', 'delete', 'remove', 'cancel', 'move', 'reschedule', 'making', 'made', 'did',
  ]);
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !stopWords.has(w));

  if (tokens.length === 0) return null;

  let best: { task: TaskItem; score: number } | null = null;
  for (const t of tasks) {
    const hay = `${t.title} ${t.notes || ''}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += tok.length;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { task: t, score };
    }
  }
  return best?.task ?? null;
}

function extractQuantityTarget(input: string): number | null {
  // Ignore time expressions like "at 8 am" or "for 2 hours" or "next 3 weeks"
  const stripped = input
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b/gi, '')
    .replace(/\b(?:for|next)\s+[\w\d]+\s+(?:hours?|mins?|minutes?|days?|weeks?|months?)\b/gi, '');
  const m = stripped.match(
    /\b([a-z0-9]+)\s+(?:dsa|leetcode|coding|math|aptitude|practice)?\s*(?:questions?|problems?|chapters?|pages?|tasks?|exercises?|sets?|reps?|modules?|videos?|lectures?)\b/i
  );
  if (!m) return null;
  const n = parseCountToken(m[1]);
  return n && n > 0 && n <= 200 ? n : null;
}

export function inferTaskEmoji(title: string, category: TaskCategory = 'personal'): string {
  const s = title.toLowerCase();
  if (/\b(birthday|bday|anniversary|party)\b/.test(s)) return '🎂';
  if (/\b(flight|fly|airport|plane)\b/.test(s)) return '✈️';
  if (/\b(train|metro|station|bus|commute)\b/.test(s)) return '🚆';
  if (/\b(gym|workout|run|jog|yoga|swim|exercise|fitness)\b/.test(s)) return '🏋️';
  if (/\b(dentist|doctor|clinic|hospital|med|pill|checkup|therapy)\b/.test(s)) return '🩺';
  if (/\b(dsa|leetcode|code|coding|bug|deploy|build|hackathon|github)\b/.test(s)) return '💻';
  if (/\b(study|exam|viva|read|chapter|book|assignment|homework|notes|class|lecture)\b/.test(s)) return '📚';
  if (/\b(bill|rent|emi|sip|salary|bank|tax|invoice|payment|pay)\b/.test(s)) return '💳';
  if (/\b(grocery|groceries|buy|shop|order|market|milk|fruit)\b/.test(s)) return '🛒';
  if (/\b(call|sync|meeting|standup|interview|zoom|phone)\b/.test(s)) return '📞';
  if (/\b(lunch|dinner|breakfast|coffee|cook|eat|tea)\b/.test(s)) return '☕';
  if (category === 'deadline') return '⚡';
  if (category === 'routine') return '🔁';
  if (category === 'focus') return '🎯';
  return '📌';
}

export function inferTravelBufferAndLocation(raw: string): {
  travelBufferMinutes?: number;
  location?: string;
} {
  const lower = raw.toLowerCase();
  if (/\b(zoom|google meet|online|remote|phone call|facetime)\b/i.test(lower)) {
    return {};
  }

  let location: string | undefined;
  const locMatch = raw.match(/\bat\s+(?:the\s+)?([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
  if (locMatch && !/\b(am|pm|noon|midnight)\b/i.test(locMatch[1])) {
    location = locMatch[1].trim();
  }

  const explicitCommute = lower.match(/\b(\d{1,2})\s*(?:min|mins|minutes?)\s*(?:travel|commute|drive|walk)\b/i);
  if (explicitCommute) {
    return {
      travelBufferMinutes: Math.min(90, Math.max(10, parseInt(explicitCommute[1], 10))),
      location,
    };
  }

  if (/\b(airport|terminal|flight)\b/i.test(lower)) {
    return { travelBufferMinutes: 45, location: location || 'Airport' };
  }
  if (/\b(railway|train station|station|bus stand|interstate)\b/i.test(lower)) {
    return { travelBufferMinutes: 30, location: location || 'Station' };
  }
  if (
    /\b(dentist|doctor|clinic|hospital|interview|campus|office|mall|downtown|across town|school|pick .* from)\b/i.test(
      lower
    )
  ) {
    return { travelBufferMinutes: 20, location };
  }
  return location ? { location } : {};
}

function detectPersonalKindFromText(lower: string): PersonalKind | undefined {
  if (/\b(birthday|bday)\b/i.test(lower)) return 'birthday';
  if (/\b(anniversary|wedding)\b/i.test(lower)) return 'anniversary';
  if (/\b(rent|electricity bill|wifi bill|water bill|emi|sip|salary|every month|monthly|bill)\b/i.test(lower)) {
    return 'bill';
  }
  if (/\b(passport|license|insurance|subscription|renewal|renew)\b/i.test(lower)) return 'renewal';
  if (/\b(occasion|festival|graduation|engagement|baby shower)\b/i.test(lower)) return 'occasion';
  return undefined;
}

function cleanTaskTitle(raw: string): string {
  let text = raw
    .replace(/^(okay|ok|hey|hi|please|cadence|so|then|and then|also)\s*,?\s*/i, '')
    .replace(/\b(today|tomorrow|tonight|day after tomorrow|this morning|this evening|this afternoon|in the morning|in the evening|in the afternoon)\b/gi, '')
    .replace(/^\s*(is|it'?s|i have to|i need to|i want to|i gotta|remind me to|schedule|add|set|create)\s+/i, '')
    .replace(/^\s*(is|it'?s)\s+/i, '')
    .replace(/\b(for the next|for next)\s+[\w\d]+\s+(days?|weeks?|months?)\b/gi, '')
    .replace(/\bfor\s+[\w\d]+\s+(hours?|mins?|minutes?)\b/gi, '')
    .replace(/\bin\s+(?:(?:an?\s+)?half\s+(?:an?\s+)?hour|[a-z0-9.]+\s+(?:hours?|hrs?|minutes?|mins?))\b/gi, '')
    .replace(/\b(?:every\s+(?:day|weekday|morning|evening)|everyday|daily)\b/gi, '')
    .replace(
      /\b(?:every|on)\s+(?:(?:mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)s?(?:\s*(?:,|and|&)\s*)?)+\b/gi,
      ''
    )
    .replace(/\b(?:at|around|by|before|on)\s+\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?\.?/gi, '')
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\.?/gi, '')
    .replace(
      /(?:\s+(?:is|on))?\s+\b(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|october|oct|november|nov|december|dec)\s+\d{1,2}(?:st|nd|rd|th)?\b/gi,
      ''
    )
    .replace(
      /(?:\s+(?:is|on))?\s+\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|october|oct|november|nov|december|dec)\b/gi,
      ''
    )
    .replace(/\bwith\s+(?:a\s+)?(?:math|maths)\s*(?:problems?|questions?|puzzles?|challenge)?\b/gi, '')
    .replace(/\b(?:hard\s*alarm|no\s*snooze|force\s*wake)\b/gi, '')
    .replace(/\b(UTC|GMT|EST|EDT|CST|CDT|MST|MDT|PST|PDT|BST|CET|CEST|IST|SGT|JST|AEST)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[.,;:\s]+$/, '')
    .trim();

  if (!text || /^(?:put|set|create|add)?\s*(?:an?\s+)?alarms?$/i.test(text)) {
    if (isPureAlarmPhrase(raw)) return 'Alarm';
  }
  if (!text) text = raw.trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildLocalPrepSuggestions(draft: ParsedTaskDraft, now: Date): ParsedTaskDraft[] {
  const lower = draft.title.toLowerCase();
  const start = new Date(draft.startIso);
  const suggestions: ParsedTaskDraft[] = [];

  if (/\b(flight|fly|airport|train|station|bus)\b/i.test(lower)) {
    const packStart = setSeconds(setMinutes(setHours(addDays(startOfDay(start), -1), 20), 30), 0);
    if (packStart.getTime() > now.getTime()) {
      suggestions.push({
        title: `Pack bag, ID & tickets for ${draft.title}`,
        startIso: packStart.toISOString(),
        endIso: new Date(packStart.getTime() + 30 * 60_000).toISOString(),
        reminderMinutes: 30,
        alarmEnabled: true,
        reasoning: 'Evening-before prep so you are not rushing in the morning.',
        category: 'deadline',
      });
    }
    const leaveStart = new Date(start.getTime() - 90 * 60_000);
    if (leaveStart.getTime() > now.getTime()) {
      suggestions.push({
        title: `Leave & commute buffer for ${draft.title}`,
        startIso: leaveStart.toISOString(),
        endIso: new Date(leaveStart.getTime() + 45 * 60_000).toISOString(),
        reminderMinutes: 15,
        alarmEnabled: true,
        reasoning: '90-min travel & check-in buffer ahead of departure.',
        category: 'personal',
      });
    }
  } else if (/\b(dentist|doctor|clinic|hospital|interview|meeting|appointment)\b/i.test(lower)) {
    const leaveStart = new Date(start.getTime() - 40 * 60_000);
    if (leaveStart.getTime() > now.getTime()) {
      suggestions.push({
        title: `Get ready & leave for ${draft.title}`,
        startIso: leaveStart.toISOString(),
        endIso: new Date(leaveStart.getTime() + 30 * 60_000).toISOString(),
        reminderMinutes: 10,
        alarmEnabled: true,
        reasoning: '30-min commute & prep buffer before your appointment.',
        category: 'personal',
      });
    }
  } else if (/\b(exam|test|presentation|pitch|viva)\b/i.test(lower)) {
    const prepDay = setSeconds(setMinutes(setHours(addDays(startOfDay(start), -1), 19), 0), 0);
    if (prepDay.getTime() > now.getTime()) {
      suggestions.push({
        title: `Final review & pack materials for ${draft.title}`,
        startIso: prepDay.toISOString(),
        endIso: new Date(prepDay.getTime() + 60 * 60_000).toISOString(),
        reminderMinutes: 15,
        alarmEnabled: true,
        reasoning: 'Night-before review block ahead of your exam/presentation.',
        category: 'focus',
      });
    }
  }

  return suggestions;
}

function findNextFreeSlot(
  day: Date,
  durationMinutes: number,
  occupied: Array<{ startMs: number; endMs: number }>,
  settings: AppSettings,
  preferPeakEnergy = false
): { start: Date; end: Date } {
  const wakeHour = parseInt(settings.routineProfile.wakeTime.split(':')[0] || '', 10);
  const sleepHour = parseInt(settings.routineProfile.sleepTime.split(':')[0] || '', 10);
  const startHr = Number.isFinite(wakeHour) ? Math.max(5, wakeHour) : settings.dayStartHour;
  const endHr = Number.isFinite(sleepHour) ? Math.min(23, sleepHour) : settings.dayEndHour;
  const dayStart = startOfDay(day);

  const sorted = [...occupied].sort((a, b) => a.startMs - b.startMs);

  const tryWindow = (winStartHr: number, winEndHr: number): { start: Date; end: Date } | null => {
    for (let mins = winStartHr * 60; mins + durationMinutes <= winEndHr * 60; mins += 15) {
      const candidateStart = new Date(dayStart.getTime() + mins * 60_000);
      const candidateEnd = new Date(candidateStart.getTime() + durationMinutes * 60_000);
      const cs = candidateStart.getTime();
      const ce = candidateEnd.getTime();
      const conflict = sorted.some((b) => cs < b.endMs && ce > b.startMs);
      if (!conflict) return { start: candidateStart, end: candidateEnd };
    }
    return null;
  };

  if (preferPeakEnergy) {
    const peakHit = tryWindow(
      Math.max(startHr, settings.routineProfile.peakStartHour),
      Math.min(endHr, settings.routineProfile.peakEndHour)
    );
    if (peakHit) return peakHit;
  }

  const generalHit = tryWindow(startHr, endHr);
  if (generalHit) return generalHit;

  const fallbackStart = setSeconds(setMinutes(setHours(dayStart, startHr), 0), 0);
  return {
    start: fallbackStart,
    end: new Date(fallbackStart.getTime() + durationMinutes * 60_000),
  };
}

export function parseLocally(
  input: string,
  tasks: TaskItem[],
  settings: AppSettings,
  now = new Date()
): ParsedCommand {
  const lower = input.toLowerCase().trim();

  // 1. Query / AI Calendar Search intent
  if (
    /^(what('?s| is) on|what do i have|show (my )?(tasks|schedule|today)|agenda|what'?s left|when is|find|search|where is)/i.test(
      lower
    )
  ) {
    if (/^(when is|find|search|where is)\b/i.test(lower)) {
      const match = findBestMatchingTask(lower, tasks);
      if (match) {
        const d = new Date(match.startIso);
        return {
          intent: 'query',
          targetTaskId: match.id,
          spokenReply: `"${match.title}" is scheduled for ${format(d, 'EEEE, MMM d')} at ${format(d, 'h:mm a')}.`,
          engine: 'local',
        };
      }
      return {
        intent: 'query',
        spokenReply: 'I could not find a matching event on your calendar.',
        engine: 'local',
      };
    }

    const todayKey = format(now, 'yyyy-MM-dd');
    const pendingToday = tasks.filter((t) => !t.completed && t.startIso.startsWith(todayKey));
    const reply =
      pendingToday.length === 0
        ? 'You have a clear slate for today.'
        : `You have ${pendingToday.length} pending item${pendingToday.length > 1 ? 's' : ''} today: ${pendingToday
            .slice(0, 3)
            .map((t) => `${t.title} at ${format(new Date(t.startIso), 'h:mm a')}`)
            .join(', ')}.`;
    return { intent: 'query', spokenReply: reply, engine: 'local' };
  }

  // 2a. Progress increment on quantity/backlog tasks ("I solved 2 DSA questions", "did 3 chapters")
  const progressMatch = lower.match(/\b(?:solved|did|finished|completed|done)\s+([a-z0-9]+)\s+(?:more\s+)?([a-z]+)/i);
  if (progressMatch) {
    const qty = parseCountToken(progressMatch[1]);
    if (qty && qty > 0) {
      const backlogMatch = findBestMatchingTask(lower, tasks.filter((t) => !t.completed && t.targetCount));
      if (backlogMatch) {
        const nextTotal = (backlogMatch.completedCount || 0) + qty;
        const target = backlogMatch.targetCount || qty;
        return {
          intent: 'progress',
          targetTaskId: backlogMatch.id,
          progressDelta: qty,
          spokenReply:
            nextTotal >= target
              ? `Awesome! Completed "${backlogMatch.title}" (${target}/${target}).`
              : `Logged +${qty} on "${backlogMatch.title}" (${nextTotal}/${target} done).`,
          engine: 'local',
        };
      }
    }
  }

  // 2. Completion intent
  if (/\b(finished|completed|done with|mark .+ done|i did|checked off)\b/i.test(lower)) {
    const activeTasks = tasks.filter((t) => !t.completed);
    const match = findBestMatchingTask(lower, activeTasks);
    if (match) {
      return {
        intent: 'complete',
        targetTaskId: match.id,
        targetQuery: input,
        spokenReply: `Marked "${match.title}" as completed.`,
        engine: 'local',
      };
    }
  }

  // 3a. Skip recurring task for today only ("Skip gym today", "Skip workout for today")
  if (/^skip\b/i.test(lower)) {
    const match = findBestMatchingTask(lower, tasks.filter((t) => Boolean(t.recurrenceRule)));
    if (match) {
      return {
        intent: 'skip_today',
        targetTaskId: match.id,
        spokenReply: `Skipped "${match.title}" for today only—tomorrow's schedule stays intact.`,
        engine: 'local',
      };
    }
  }

  // 3. Delete / cancel / clear completed intent
  if (/^(clear|delete|remove)\s+(all\s+)?(completed|done|finished)\b/i.test(lower)) {
    return {
      intent: 'clear_completed',
      spokenReply: 'Cleared all completed tasks from your list.',
      engine: 'local',
    };
  }

  if (/^(delete|remove|cancel|clear)\b/i.test(lower)) {
    const match = findBestMatchingTask(lower, tasks);
    if (match) {
      return {
        intent: 'delete',
        targetTaskId: match.id,
        targetQuery: input,
        spokenReply: `Removed "${match.title}" from your calendar.`,
        engine: 'local',
      };
    }
  }

  // 4b. Running Late / Domino Ripple Shift intent
  if (/\b(running late|woke up .* late|got delayed|push my (day|afternoon|tasks)|shift my flexible)\b/i.test(lower)) {
    const mins = extractDurationMinutes(lower.replace(/\bby\s+/i, 'for '), 30);
    const hrExplicit = lower.match(/\b(\d+|an|one|two)\s+hours?\s+late\b/i);
    const finalShift = hrExplicit
      ? (parseCountToken(hrExplicit[1] === 'an' ? 'one' : hrExplicit[1]) ?? 1) * 60
      : mins;
    return {
      intent: 'ripple_shift',
      shiftMinutes: finalShift,
      spokenReply: `Shifted your flexible tasks today by ${finalShift} minutes while keeping fixed anchors locked.`,
      engine: 'local',
    };
  }

  // 4. Reschedule intent
  if (/^(move|reschedule|shift|postpone)\b/i.test(lower)) {
    const match = findBestMatchingTask(lower, tasks.filter((t) => !t.completed));
    const parsedTime = extractTime(lower);
    if (match && parsedTime) {
      const oldStart = new Date(match.startIso);
      const oldEnd = new Date(match.endIso);
      const durationMs = Math.max(1800_000, oldEnd.getTime() - oldStart.getTime());
      let targetDay = extractWeekdayTarget(lower, now) || extractExplicitDate(lower, now) || startOfDay(oldStart);
      if (/\btomorrow\b/i.test(lower)) targetDay = addDays(startOfDay(now), 1);
      if (/\btoday\b/i.test(lower)) targetDay = startOfDay(now);
      const newStart = setSeconds(setMinutes(setHours(targetDay, parsedTime.hour), parsedTime.minute), 0);
      const newEnd = new Date(newStart.getTime() + durationMs);
      const onlyToday = Boolean(match.recurrenceRule && /\b(today|tonight|this evening|this morning)\b/i.test(lower));
      return {
        intent: 'reschedule',
        targetTaskId: match.id,
        overrideOnlyToday: onlyToday,
        newStartIso: newStart.toISOString(),
        newEndIso: newEnd.toISOString(),
        spokenReply: onlyToday
          ? `Moved "${match.title}" for today only to ${format(newStart, 'h:mm a')}.`
          : `Moved "${match.title}" to ${format(newStart, 'EEE, MMM d')} at ${format(newStart, 'h:mm a')}.`,
        engine: 'local',
      };
    }
  }

  // 5. Smart Timetable & Multi-Alarm Brain Dump
  const clauses = splitMultiCommandClauses(input);
  const globalMathHard = wantsMathHardAlarm(input);
  const globalIsAlarm = isPureAlarmPhrase(input);
  const hasMultipleTimedClauses = clauses.filter((c) => extractTime(c) !== null || extractRelativeOffsetMs(c) !== null).length >= 2;

  if ((settings.enableSmartScheduler || hasMultipleTimedClauses) && clauses.length >= 2) {
    let baseDay = startOfDay(now);
    let globalHasExplicitDay = false;
    if (/\bday after tomorrow\b/i.test(lower)) {
      baseDay = addDays(startOfDay(now), 2);
      globalHasExplicitDay = true;
    } else if (/\btomorrow\b/i.test(lower)) {
      baseDay = addDays(startOfDay(now), 1);
      globalHasExplicitDay = true;
    } else if (/\btoday\b|\btonight\b/i.test(lower)) {
      baseDay = startOfDay(now);
      globalHasExplicitDay = true;
    } else {
      const explicitOrWeekday = extractExplicitDate(lower, now) || extractWeekdayTarget(lower, now);
      if (explicitOrWeekday) {
        baseDay = explicitOrWeekday;
        globalHasExplicitDay = true;
      }
    }

    const occupied = tasks
      .filter((t) => !t.completed && isSameDay(new Date(t.startIso), baseDay))
      .map((t) => ({
        startMs: new Date(t.startIso).getTime(),
        endMs: new Date(t.endIso).getTime(),
      }));

    // Anchor explicit-time clauses first, then place flexible clauses around them
    const fixedClauses: Array<{ clause: string; time?: { hour: number; minute: number }; relMs?: number; dur: number }> = [];
    const flexClauses: Array<{ clause: string; dur: number }> = [];

    for (const c of clauses) {
      const relMs = extractRelativeOffsetMs(c);
      const t = relMs === null ? extractTime(c) : null;
      const dur = extractDurationMinutes(c, globalIsAlarm && !t ? 30 : 45);
      if (relMs !== null) fixedClauses.push({ clause: c, relMs, dur });
      else if (t) fixedClauses.push({ clause: c, time: t, dur });
      else flexClauses.push({ clause: c, dur });
    }

    const arranged: ParsedTaskDraft[] = [];

    for (const fc of fixedClauses) {
      const cLower = fc.clause.toLowerCase();
      let clauseHasExplicitDay = false;
      let clauseDay = baseDay;
      if (/\bday after tomorrow\b/i.test(cLower)) {
        clauseDay = addDays(startOfDay(now), 2);
        clauseHasExplicitDay = true;
      } else if (/\btomorrow\b/i.test(cLower)) {
        clauseDay = addDays(startOfDay(now), 1);
        clauseHasExplicitDay = true;
      } else if (/\btoday\b|\btonight\b/i.test(cLower)) {
        clauseDay = startOfDay(now);
        clauseHasExplicitDay = true;
      } else {
        const cExplicit = extractExplicitDate(cLower, now) || extractWeekdayTarget(cLower, now);
        if (cExplicit) {
          clauseDay = cExplicit;
          clauseHasExplicitDay = true;
        }
      }

      let s: Date;
      if (fc.relMs !== undefined) {
        s = new Date(now.getTime() + fc.relMs);
      } else {
        const tm = fc.time!;
        s = setSeconds(setMinutes(setHours(clauseDay, tm.hour), tm.minute), 0);
        if (!globalHasExplicitDay && !clauseHasExplicitDay && s.getTime() <= now.getTime() + 60_000) {
          s = setSeconds(setMinutes(setHours(addDays(clauseDay, 1), tm.hour), tm.minute), 0);
        }
        const foreignTz = extractTimezoneOffsetMinutes(fc.clause);
        if (foreignTz) {
          const localOffsetFromUtcMins = -s.getTimezoneOffset();
          s = new Date(s.getTime() + (localOffsetFromUtcMins - foreignTz.offsetMins) * 60_000);
        }
      }

      const clauseIsAlarm = isPureAlarmPhrase(fc.clause) || (globalIsAlarm && cleanAlarmMathNoise(fc.clause).length <= 16);
      const dur = clauseIsAlarm ? 15 : fc.dur;
      const e = new Date(s.getTime() + dur * 60_000);
      occupied.push({ startMs: s.getTime(), endMs: e.getTime() + (clauseIsAlarm ? 0 : 15 * 60_000) });

      let title = cleanTaskTitle(fc.clause);
      if (clauseIsAlarm && (title === 'Alarm' || /^\d/.test(title) || title.length < 2)) {
        title = `Alarm (${format(s, 'h:mm a')})`;
      }
      const isHardAnchor =
        globalMathHard ||
        wantsMathHardAlarm(fc.clause) ||
        /\b(dentist|doctor|flight|train|exam|interview|appointment|meeting|school|pick|alarm|wake)\b/i.test(
          `${title} ${fc.clause}`
        );
      const travel = clauseIsAlarm ? {} : inferTravelBufferAndLocation(fc.clause);
      arranged.push({
        title,
        startIso: s.toISOString(),
        endIso: e.toISOString(),
        reminderMinutes: clauseIsAlarm ? 0 : settings.defaultReminderMinutes,
        alarmEnabled: true,
        isFixed: true,
        hardAlarm: Boolean(settings.enableHardAlarms && isHardAnchor),
        emoji: clauseIsAlarm ? '⏰' : inferTaskEmoji(title, 'personal'),
        ...travel,
        reasoning: clauseIsAlarm
          ? `${globalMathHard || wantsMathHardAlarm(fc.clause) ? 'Hard Math Alarm' : 'Alarm'} set for ${format(s, 'EEE, MMM d · h:mm a')}.`
          : `Anchored at ${format(s, 'h:mm a')} as requested.`,
        category: clauseIsAlarm ? 'deadline' : 'personal',
      });
    }

    for (const fl of flexClauses) {
      const isStudy = /\b(study|read|code|project|assignment|work|exam|write|dsa|leetcode)\b/i.test(fl.clause);
      const targetCount = extractQuantityTarget(fl.clause) ?? undefined;
      const pKind = detectPersonalKindFromText(fl.clause.toLowerCase());
      const slot = findNextFreeSlot(baseDay, fl.dur, occupied, settings, isStudy);
      occupied.push({ startMs: slot.start.getTime(), endMs: slot.end.getTime() + 15 * 60_000 });
      const title = cleanTaskTitle(fl.clause);
      const cat: TaskCategory = isStudy ? 'focus' : 'personal';
      const travel = inferTravelBufferAndLocation(fl.clause);
      arranged.push({
        title,
        startIso: slot.start.toISOString(),
        endIso: slot.end.toISOString(),
        reminderMinutes: settings.defaultReminderMinutes,
        alarmEnabled: true,
        targetCount,
        completedCount: targetCount ? 0 : undefined,
        personalKind: pKind,
        isBacklog: Boolean(targetCount || /\b(backlog|whenever free)\b/i.test(fl.clause)),
        emoji: inferTaskEmoji(title, cat),
        ...travel,
        reasoning: isStudy
          ? `Placed in peak focus window (${format(slot.start, 'h:mm a')}) by Smart Timetable Manager.`
          : `Auto-scheduled into an open ${fl.dur}-min slot by Smart Timetable Manager.`,
        category: cat,
      });
    }

    arranged.sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());
    const suggestedPrep = settings.enableSmartPrepSuggestions
      ? arranged.flatMap((d) => buildLocalPrepSuggestions(d, now)).slice(0, 3)
      : undefined;

    const triageItems = arranged.map((d, idx) => {
      const bucket: 'calendar' | 'flex' | 'personal' = d.personalKind
        ? 'personal'
        : d.isBacklog
          ? 'flex'
          : 'calendar';
      return {
        id: `triage-${idx}`,
        bucket,
        selected: true,
        draft: d,
      };
    });
    const distinctBuckets = new Set(triageItems.map((item) => item.bucket));
    const hasMixedBuckets = distinctBuckets.size >= 2;

    return {
      intent: 'create',
      tasks: arranged,
      triageItems: hasMixedBuckets ? triageItems : undefined,
      suggestedPrepTasks: suggestedPrep && suggestedPrep.length > 0 ? suggestedPrep : undefined,
      spokenReply: hasMixedBuckets
        ? `Sorted ${arranged.length} items across Calendar, Flex Queue, and Personal — review and save in 1 tap.`
        : `Arranged ${arranged.length} tasks for ${format(baseDay, 'EEEE, MMM d')} without conflicts.`,
      engine: 'local',
    };
  }

  // 6. Single Create Task with Human Common Sense
  const relativeOffsetMs = extractRelativeOffsetMs(lower);
  const parsedTime = relativeOffsetMs === null ? extractTime(lower) : null;
  const hour = parsedTime?.hour ?? 10;
  const minute = parsedTime?.minute ?? 0;
  const durationMins = extractDurationMinutes(lower, 45);

  let startDate: Date | null = null;
  let deadlineIso: string | undefined;
  let reasoning = '';
  let category: TaskCategory = 'personal';
  let reminderMinutes = settings.defaultReminderMinutes;

  let recurrenceRule: string | undefined;
  let recurrenceLabel: string | undefined;

  const spanMatch = lower.match(/(?:for\s+(?:the\s+)?next|for)\s+([a-z0-9]+)\s+(days?|weeks?|months?)/i);
  const isDailyPhrase = /\b(every\s+day|everyday|daily|every\s+morning|every\s+evening|go to gym|workout|meditate)\b/i.test(lower);
  const isWeekdayPhrase = /\b(every\s+weekday|weekdays)\b/i.test(lower);
  const multiWeekday = relativeOffsetMs === null ? extractMultiWeekdayRecurrence(lower) : null;

  if (multiWeekday) {
    const qty = spanMatch ? parseCountToken(spanMatch[1]) : null;
    const unit = spanMatch?.[2].toLowerCase() ?? '';
    const count =
      qty && unit.startsWith('week')
        ? Math.max(1, qty * multiWeekday.byday.length)
        : qty && unit.startsWith('month')
          ? Math.max(1, qty * 4 * multiWeekday.byday.length)
          : 20;
    recurrenceRule = `RRULE:FREQ=WEEKLY;BYDAY=${multiWeekday.byday.join(',')};COUNT=${count}`;
    recurrenceLabel = multiWeekday.label;
    category = 'routine';
    const todayIdx = now.getDay();
    const minOffset = Math.min(
      ...multiWeekday.dayIndices.map((idx) => (idx - todayIdx + 7) % 7)
    );
    startDate = addDays(startOfDay(now), minOffset);
    reasoning = `Recurring ${multiWeekday.label} at ${format(setMinutes(setHours(now, hour), minute), 'h:mm a')}.`;
  } else if (spanMatch) {
    const qty = parseCountToken(spanMatch[1]) ?? 7;
    const unit = spanMatch[2].toLowerCase();
    const totalDays = unit.startsWith('week') ? qty * 7 : unit.startsWith('month') ? qty * 30 : qty;

    if (isWeekdayPhrase) {
      const count = Math.max(1, Math.round((totalDays / 7) * 5));
      recurrenceRule = `RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;COUNT=${count}`;
      recurrenceLabel = `Weekdays · ${qty} ${unit}`;
    } else {
      recurrenceRule = `RRULE:FREQ=DAILY;COUNT=${totalDays}`;
      recurrenceLabel = `Daily · ${totalDays} days`;
    }
    category = 'routine';
    reasoning = `Scheduled ${recurrenceLabel.toLowerCase()} starting at ${format(setMinutes(setHours(now, hour), minute), 'h:mm a')}.`;
  } else if (isWeekdayPhrase) {
    recurrenceRule = 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;COUNT=20';
    recurrenceLabel = 'Weekdays';
    category = 'routine';
  } else if (isDailyPhrase) {
    recurrenceRule = 'RRULE:FREQ=DAILY;COUNT=14';
    recurrenceLabel = 'Daily · 14 days';
    category = 'routine';
  }

  const matchedHoliday = HOLIDAYS.find(
    (h) =>
      (h.countries.includes(settings.country) || settings.country === 'GLOBAL') &&
      h.keywords.some((kw) => lower.includes(kw))
  );

  if (matchedHoliday) {
    const holidayDate = nextOccurrenceOfMonthDay(now, matchedHoliday.month, matchedHoliday.day);
    deadlineIso = setMinutes(setHours(holidayDate, 18), 0).toISOString();
    const isPrepTask = /\b(make|create|buy|prepare|card|gift|decor|plan|invite|bake|outfit)\b/i.test(lower);
    const daysUntilHoliday = Math.round((startOfDay(holidayDate).getTime() - startOfDay(now).getTime()) / 86400_000);

    if (isPrepTask) {
      const leadDays = daysUntilHoliday > 4 ? 2 : daysUntilHoliday > 1 ? 1 : 0;
      startDate = addDays(startOfDay(holidayDate), -leadDays);
      category = 'deadline';
      reminderMinutes = Math.max(reminderMinutes, 120);
      reasoning = `${matchedHoliday.label} is on ${format(holidayDate, 'MMM d, yyyy')} — scheduled prep ${
        leadDays > 0 ? `${leadDays} day${leadDays > 1 ? 's' : ''} before` : 'today'
      } so it's ready in time.`;
    } else {
      startDate = startOfDay(holidayDate);
      reasoning = `Recognized ${matchedHoliday.label} on ${format(holidayDate, 'MMM d, yyyy')}.`;
    }
  }

  if (!startDate) {
    if (/\bday after tomorrow\b/i.test(lower)) {
      startDate = addDays(startOfDay(now), 2);
    } else if (/\btomorrow\b/i.test(lower)) {
      startDate = addDays(startOfDay(now), 1);
    } else if (/\btoday\b|\btonight\b|\bthis (morning|afternoon|evening)\b/i.test(lower)) {
      startDate = startOfDay(now);
    } else {
      startDate = extractExplicitDate(lower, now) || extractWeekdayTarget(lower, now);
    }
  }

  if (!startDate) {
    const candidateToday = setSeconds(setMinutes(setHours(startOfDay(now), hour), minute), 0);
    if (parsedTime && candidateToday.getTime() > now.getTime() + 10 * 60_000) {
      startDate = startOfDay(now);
    } else if (parsedTime) {
      startDate = addDays(startOfDay(now), 1);
      if (!reasoning) {
        reasoning = `${format(candidateToday, 'h:mm a')} has passed today — starting tomorrow morning.`;
      }
    } else {
      startDate = now.getHours() >= 19 ? addDays(startOfDay(now), 1) : startOfDay(now);
    }
  }

  let finalStart =
    relativeOffsetMs !== null
      ? new Date(now.getTime() + relativeOffsetMs)
      : setSeconds(setMinutes(setHours(startDate, hour), minute), 0);
  if (relativeOffsetMs !== null) {
    const mins = Math.round(relativeOffsetMs / 60_000);
    reasoning = `Quick countdown: scheduled ${mins >= 60 ? `${(mins / 60).toFixed(mins % 60 === 0 ? 0 : 1)} hr` : `${mins} min`} from now (${format(finalStart, 'h:mm a')}).`;
  } else if (!parsedTime && !matchedHoliday && startOfDay(startDate).getTime() === startOfDay(now).getTime()) {
    const nextHour = Math.min(settings.dayEndHour - 1, Math.max(settings.dayStartHour, now.getHours() + 1));
    finalStart = setSeconds(setMinutes(setHours(startDate, nextHour), 0), 0);
  }

  const foreignTz = parsedTime ? extractTimezoneOffsetMinutes(input) : null;
  if (foreignTz && parsedTime) {
    // Convert wall-clock time from foreignTz to user's local timezone
    const localOffsetFromUtcMins = -finalStart.getTimezoneOffset();
    const diffMins = localOffsetFromUtcMins - foreignTz.offsetMins;
    finalStart = new Date(finalStart.getTime() + diffMins * 60_000);
    reasoning = `Converted ${String(parsedTime.hour).padStart(2, '0')}:${String(parsedTime.minute).padStart(2, '0')} ${foreignTz.code} to your local time (${format(finalStart, 'h:mm a')}).`;
  }

  const finalEnd = new Date(
    finalStart.getTime() + (category === 'routine' ? 60 : relativeOffsetMs !== null && isPureAlarmPhrase(input) ? 15 : durationMins) * 60_000
  );

  if (!deadlineIso && /\b(before|by)\b/i.test(lower)) {
    const dlDay = extractExplicitDate(lower, now) || extractWeekdayTarget(lower, now);
    if (dlDay && dlDay.getTime() > finalStart.getTime()) {
      deadlineIso = setHours(dlDay, 18).toISOString();
      if (!reasoning) {
        reasoning = `Deadline is ${format(dlDay, 'EEE, MMM d')} — scheduled ahead of time with an advance alarm.`;
      }
    }
  }

  if (!reasoning) {
    reasoning = recurrenceLabel
      ? `${recurrenceLabel} · Alarm set ${reminderMinutes} min prior.`
      : `Scheduled for ${format(finalStart, 'EEE, MMM d')} at ${format(finalStart, 'h:mm a')} with a ${reminderMinutes}-min pre-alarm.`;
  }

  // Personal occasion detection: Birthdays, Anniversaries, Monthly Bills, Renewals, Special Occasions
  const detectedPersonalKind = detectPersonalKindFromText(lower);

  let title = cleanTaskTitle(input);
  const singleIsAlarm = isPureAlarmPhrase(input);
  if (singleIsAlarm && (title === 'Alarm' || title.length < 2)) {
    title = `Alarm (${format(finalStart, 'h:mm a')})`;
  }
  const targetCount = extractQuantityTarget(input);
  const explicitBacklogKeyword = /\b(backlog|flex queue|to-?do|task list|unscheduled|whenever i'?m free|when free)\b/i.test(lower);
  const hasSpecificTime = Boolean(parsedTime || relativeOffsetMs !== null);
  const isQuantityGoalWithoutTime = Boolean(targetCount && !hasSpecificTime && !recurrenceRule && !matchedHoliday);
  const isBacklog = explicitBacklogKeyword || isQuantityGoalWithoutTime;

  const isHardAnchor =
    !isBacklog &&
    (globalMathHard ||
      /\b(dentist|doctor|flight|train|exam|interview|appointment|meeting|class|alarm|wake)\b/i.test(
        `${title} ${input}`
      ));
  const isFixedAnchor = !isBacklog && (isHardAnchor || hasSpecificTime);
  const singleCategory: TaskCategory = isBacklog ? 'focus' : detectedPersonalKind || singleIsAlarm ? 'deadline' : category;
  const travel = isBacklog || singleIsAlarm ? {} : inferTravelBufferAndLocation(input);
  const draft: ParsedTaskDraft = {
    title,
    startIso: finalStart.toISOString(),
    endIso: finalEnd.toISOString(),
    deadlineIso,
    recurrenceRule,
    recurrenceLabel,
    reminderMinutes: detectedPersonalKind ? Math.max(reminderMinutes, 1440) : singleIsAlarm ? 0 : reminderMinutes,
    alarmEnabled: !isBacklog,
    isFixed: isFixedAnchor,
    hardAlarm: Boolean(settings.enableHardAlarms && isHardAnchor),
    isBacklog,
    targetCount: targetCount ?? undefined,
    completedCount: targetCount ? 0 : undefined,
    emoji: singleIsAlarm ? '⏰' : inferTaskEmoji(title, singleCategory),
    ...travel,
    reasoning: isBacklog
      ? `Added to Flex Queue (${format(finalStart, 'MMM d')}) so it won't clutter your calendar—Cadence will nudge you when you're free.`
      : detectedPersonalKind
        ? `Scheduled "${title}" — confirm below if you want to save it permanently in Personal.`
        : singleIsAlarm && globalMathHard
          ? `Hard Math Alarm set for ${format(finalStart, 'EEE, MMM d · h:mm a')}.`
          : reasoning,
    category: singleCategory,
  };

  const suggestedPrepTasks = settings.enableSmartPrepSuggestions && !isBacklog && !singleIsAlarm ? buildLocalPrepSuggestions(draft, now) : [];

  return {
    intent: 'create',
    tasks: [draft],
    suggestedPrepTasks: suggestedPrepTasks.length > 0 ? suggestedPrepTasks : undefined,
    personalPromptCandidate: detectedPersonalKind
      ? { taskIndex: 0, kind: detectedPersonalKind, title }
      : undefined,
    spokenReply: isBacklog
      ? `Added "${title}"${targetCount ? ` (0/${targetCount})` : ''} to your Flex Queue for ${format(finalStart, 'EEEE, MMM d')}. I'll nudge you when you have a free slot.`
      : detectedPersonalKind
        ? `Scheduled "${title}" for ${format(finalStart, 'EEEE, MMM d')}. Would you like to save this in Personal?`
        : `Scheduled "${title}" for ${format(finalStart, 'EEEE, MMM d')} at ${format(finalStart, 'h:mm a')}${
            recurrenceLabel ? ` (${recurrenceLabel})` : ''
          }.`,
    engine: 'local',
  };
}

const VALID_CATEGORIES = new Set<TaskCategory>(['focus', 'routine', 'personal', 'deadline']);
const VALID_INTENTS = new Set<CommandIntent>([
  'create',
  'complete',
  'progress',
  'skip_today',
  'clear_completed',
  'delete',
  'reschedule',
  'ripple_shift',
  'query',
]);

function parseModelJsonSafely(rawText: string): unknown {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return stripDangerousKeys(JSON.parse(stripped));
}

function normalizeAiDraft(raw: unknown, settings: AppSettings, now: Date): ParsedTaskDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ParsedTaskDraft>;
  const title = clampSafeText(typeof r.title === 'string' ? r.title.trim() : '', 200);
  if (!title) return null;

  const category: TaskCategory = VALID_CATEGORIES.has(r.category as TaskCategory)
    ? (r.category as TaskCategory)
    : 'personal';

  const parsedStartMs = typeof r.startIso === 'string' ? Date.parse(r.startIso) : Number.NaN;
  const fallbackStartMs = setSeconds(setMinutes(setHours(now, Math.min(22, now.getHours() + 1)), 0), 0).getTime();
  const startMs = Number.isNaN(parsedStartMs) ? fallbackStartMs : parsedStartMs;

  const parsedEndMs = typeof r.endIso === 'string' ? Date.parse(r.endIso) : Number.NaN;
  const endMs =
    Number.isNaN(parsedEndMs) || parsedEndMs <= startMs ? startMs + 45 * 60_000 : parsedEndMs;

  const deadlineIso =
    typeof r.deadlineIso === 'string' && !Number.isNaN(Date.parse(r.deadlineIso))
      ? new Date(Date.parse(r.deadlineIso)).toISOString()
      : undefined;

  const checklist: ChecklistItem[] | undefined = Array.isArray(r.checklist)
    ? r.checklist
        .filter((c) => c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim())
        .slice(0, 12)
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id ? c.id.slice(0, 32) : `chk-${idx}`,
          text: clampSafeText(c.text.trim(), 160),
          done: Boolean(c.done),
        }))
    : undefined;

  const isBacklog = Boolean(r.isBacklog);
  const travel = isBacklog ? {} : inferTravelBufferAndLocation(`${title} ${r.location || ''}`);
  const reminderMinutes =
    typeof r.reminderMinutes === 'number' && Number.isFinite(r.reminderMinutes)
      ? Math.max(0, Math.min(10080, Math.round(r.reminderMinutes)))
      : settings.defaultReminderMinutes;

  const targetCount =
    typeof r.targetCount === 'number' && Number.isFinite(r.targetCount) && r.targetCount > 0
      ? Math.min(200, Math.round(r.targetCount))
      : undefined;

  return {
    title,
    notes: typeof r.notes === 'string' && r.notes.trim() ? clampSafeText(r.notes.trim(), 1000) : undefined,
    checklist: checklist && checklist.length > 0 ? checklist : undefined,
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
    deadlineIso,
    allDay: Boolean(r.allDay),
    recurrenceRule: typeof r.recurrenceRule === 'string' ? clampSafeText(r.recurrenceRule, 140) : undefined,
    recurrenceLabel: typeof r.recurrenceLabel === 'string' ? clampSafeText(r.recurrenceLabel, 60) : undefined,
    reminderMinutes,
    alarmEnabled: isBacklog ? false : r.alarmEnabled ?? true,
    isFixed: Boolean(r.isFixed),
    hardAlarm: Boolean(r.hardAlarm && settings.enableHardAlarms),
    personalKind: r.personalKind,
    isBacklog,
    targetCount,
    completedCount: targetCount ? Math.max(0, Math.min(targetCount, Math.round(r.completedCount ?? 0))) : undefined,
    emoji: typeof r.emoji === 'string' && r.emoji.trim() ? clampSafeText(r.emoji.trim(), 8) : inferTaskEmoji(title, category),
    location: typeof r.location === 'string' && r.location.trim() ? clampSafeText(r.location.trim(), 100) : travel.location,
    travelBufferMinutes:
      typeof r.travelBufferMinutes === 'number' && Number.isFinite(r.travelBufferMinutes) && r.travelBufferMinutes > 0
        ? Math.min(120, Math.round(r.travelBufferMinutes))
        : travel.travelBufferMinutes,
    reasoning:
      typeof r.reasoning === 'string' && r.reasoning.trim()
        ? clampSafeText(r.reasoning.trim(), 240)
        : 'Planned by Cadence AI.',
    category,
  };
}

function guardSingleCreateAction(
  normalizedTasks: ParsedTaskDraft[] | undefined,
  parsed: Partial<ParsedCommand>,
  originalInput: string,
  tasks: TaskItem[],
  settings: AppSettings,
  now: Date
): ParsedCommand | null {
  if (!normalizedTasks || normalizedTasks.length === 0) return null;

  let finalTasks = normalizedTasks;
  const explicitMathHard = wantsMathHardAlarm(originalInput);
  const localRef = parseLocally(originalInput, tasks, settings, now);
  const noForeignTz = !extractTimezoneOffsetMinutes(originalInput);
  const localTimed = (localRef.tasks || []).filter((t) => !t.isBacklog);
  const inputHasRelativeOffset = extractRelativeOffsetMs(originalInput) !== null;
  const inputHasClockTime = extractTime(originalInput) !== null;
  const inputHasAnyExplicitTime = inputHasClockTime || inputHasRelativeOffset;

  if (noForeignTz && localRef.intent === 'create' && (localTimed.length >= 2 || (localTimed.length === 1 && isPureAlarmPhrase(originalInput)))) {
    if (finalTasks.length < localTimed.length && isPureAlarmPhrase(originalInput)) {
      finalTasks = localTimed;
    } else {
      const clauses = splitMultiCommandClauses(originalInput);
      const usedRefIndices = new Set<number>();
      finalTasks = finalTasks.map((aiTask, idx) => {
        const aiDate = new Date(aiTask.startIso);
        let refIdx = localTimed.findIndex((r, rIdx) => {
          if (usedRefIndices.has(rIdx)) return false;
          const rd = new Date(r.startIso);
          return rd.getHours() === aiDate.getHours() && rd.getMinutes() === aiDate.getMinutes();
        });
        if (refIdx === -1) {
          refIdx = localTimed.findIndex((r, rIdx) => {
            if (usedRefIndices.has(rIdx)) return false;
            const rd = new Date(r.startIso);
            return (rd.getHours() % 12) === (aiDate.getHours() % 12) && rd.getMinutes() === aiDate.getMinutes();
          });
        }
        if (refIdx === -1 && idx < localTimed.length && !usedRefIndices.has(idx)) {
          refIdx = idx;
        }
        if (refIdx === -1) return aiTask;
        usedRefIndices.add(refIdx);
        const ref = localTimed[refIdx];
        const refTime = new Date(ref.startIso);
        const clauseText = clauses[refIdx] || originalInput;
        const clauseIsRelative = extractRelativeOffsetMs(clauseText) !== null || (inputHasRelativeOffset && !inputHasClockTime);
        const clauseHasClockOrRel = extractTime(clauseText) !== null || clauseIsRelative || inputHasAnyExplicitTime;
        const timeMismatchMins = Math.abs(aiDate.getTime() - refTime.getTime()) / 60_000;
        const clockMismatch = aiDate.getHours() !== refTime.getHours() || aiDate.getMinutes() !== refTime.getMinutes();
        const shouldPinExactTime =
          !aiTask.isBacklog &&
          (clauseHasClockOrRel || aiDate.getTime() <= now.getTime()) &&
          (isPureAlarmPhrase(originalInput) || ref.isFixed) &&
          (clauseIsRelative
            ? timeMismatchMins > 5 || aiDate.getTime() <= now.getTime()
            : clockMismatch || timeMismatchMins > 15 || aiDate.getTime() <= now.getTime());
        return {
          ...aiTask,
          startIso: shouldPinExactTime ? ref.startIso : aiTask.startIso,
          endIso: shouldPinExactTime ? ref.endIso : aiTask.endIso,
          isFixed: aiTask.isFixed || ref.isFixed,
          hardAlarm: Boolean(settings.enableHardAlarms && (aiTask.hardAlarm || ref.hardAlarm || explicitMathHard)),
          reminderMinutes: ref.reminderMinutes === 0 && isPureAlarmPhrase(originalInput) ? 0 : aiTask.reminderMinutes,
        };
      });
    }
  } else if (explicitMathHard || isPureAlarmPhrase(originalInput)) {
    finalTasks = finalTasks.map((t) => ({
      ...t,
      alarmEnabled: !t.isBacklog,
      isFixed: true,
      hardAlarm: Boolean(settings.enableHardAlarms),
    }));
  }

  const normalizedPrep =
    settings.enableSmartPrepSuggestions && Array.isArray(parsed.suggestedPrepTasks)
      ? parsed.suggestedPrepTasks
          .map((d) => normalizeAiDraft(d, settings, now))
          .filter((d): d is ParsedTaskDraft => d !== null)
          .slice(0, 4)
      : [];

  const triage =
    finalTasks.length >= 2
      ? finalTasks.map((d, idx) => ({
          id: `triage-${idx}`,
          bucket: (d.personalKind ? 'personal' : d.isBacklog ? 'flex' : 'calendar') as
            | 'calendar'
            | 'flex'
            | 'personal',
          selected: true,
          draft: d,
        }))
      : undefined;
  const hasMixed = triage ? new Set(triage.map((i) => i.bucket)).size >= 2 : false;

  return {
    intent: 'create',
    tasks: finalTasks,
    triageItems: hasMixed ? triage : undefined,
    suggestedPrepTasks: normalizedPrep,
    personalPromptCandidate: parsed.personalPromptCandidate,
    spokenReply:
      typeof parsed.spokenReply === 'string' && parsed.spokenReply.trim()
        ? clampSafeText(parsed.spokenReply.trim(), 420)
        : 'Updated your Cadence schedule.',
    engine: 'gemini',
  };
}

function normalizeActionItem(
  rawAction: unknown,
  originalInput: string,
  tasks: TaskItem[],
  settings: AppSettings,
  now: Date
): ParsedCommand | null {
  if (!rawAction || typeof rawAction !== 'object') return null;
  const rawObj = rawAction as Record<string, unknown>;
  const parsed = rawAction as Partial<ParsedCommand>;
  const intent = parsed.intent;
  if (!intent || !VALID_INTENTS.has(intent)) return null;

  if (intent === 'create') {
    const rawList = Array.isArray(parsed.tasks)
      ? parsed.tasks
      : typeof rawObj.title === 'string' && rawObj.title.trim()
        ? [rawAction]
        : [];
    const normalizedTasks = rawList
      .map((d) => normalizeAiDraft(d, settings, now))
      .filter((d): d is ParsedTaskDraft => d !== null)
      .slice(0, 25);
    return guardSingleCreateAction(normalizedTasks, parsed, originalInput, tasks, settings, now);
  }

  const candidateId =
    typeof parsed.targetTaskId === 'string'
      ? parsed.targetTaskId
      : typeof rawObj.taskId === 'string'
        ? rawObj.taskId
        : typeof rawObj.id === 'string'
          ? rawObj.id
          : undefined;
  let resolvedTargetId = candidateId;
  const needsTarget =
    intent === 'complete' ||
    intent === 'progress' ||
    intent === 'skip_today' ||
    intent === 'delete' ||
    intent === 'reschedule';

  if (needsTarget && (!resolvedTargetId || !tasks.some((t) => t.id === resolvedTargetId))) {
    const hint = typeof parsed.targetQuery === 'string' && parsed.targetQuery.trim()
      ? parsed.targetQuery
      : typeof rawObj.title === 'string' && rawObj.title.trim()
        ? rawObj.title
        : originalInput;
    const matched = findBestMatchingTask(hint, tasks);
    if (!matched) return null;
    resolvedTargetId = matched.id;
  }

  let safeNewStartIso = parsed.newStartIso ?? (typeof rawObj.startIso === 'string' ? rawObj.startIso : undefined);
  let safeNewEndIso = parsed.newEndIso ?? (typeof rawObj.endIso === 'string' ? rawObj.endIso : undefined);
  if (intent === 'reschedule') {
    const ns = typeof safeNewStartIso === 'string' ? Date.parse(safeNewStartIso) : Number.NaN;
    if (Number.isNaN(ns)) return null;
    const ne = typeof safeNewEndIso === 'string' ? Date.parse(safeNewEndIso) : Number.NaN;
    safeNewStartIso = new Date(ns).toISOString();
    safeNewEndIso = Number.isNaN(ne) || ne <= ns ? new Date(ns + 45 * 60_000).toISOString() : new Date(ne).toISOString();
  }

  const rawShift = parsed.shiftMinutes ?? rawObj.offsetMinutes ?? rawObj.minutes;

  return {
    intent,
    targetTaskId: resolvedTargetId,
    targetQuery: typeof parsed.targetQuery === 'string' ? clampSafeText(parsed.targetQuery, 120) : undefined,
    progressDelta:
      typeof parsed.progressDelta === 'number' && Number.isFinite(parsed.progressDelta) && parsed.progressDelta > 0
        ? Math.min(200, Math.round(parsed.progressDelta))
        : undefined,
    overrideOnlyToday: Boolean(parsed.overrideOnlyToday),
    newStartIso: safeNewStartIso,
    newEndIso: safeNewEndIso,
    shiftMinutes:
      typeof rawShift === 'number' && Number.isFinite(rawShift)
        ? Math.max(5, Math.min(240, Math.round(rawShift)))
        : undefined,
    spokenReply:
      typeof parsed.spokenReply === 'string' && parsed.spokenReply.trim()
        ? clampSafeText(parsed.spokenReply.trim(), 420)
        : 'Updated your Cadence schedule.',
    engine: 'gemini',
  };
}

export function normalizeAndGuardAiCommand(
  rawParsed: unknown,
  originalInput: string,
  tasks: TaskItem[],
  settings: AppSettings,
  now = new Date()
): ParsedCommand {
  if (!rawParsed || typeof rawParsed !== 'object') {
    return parseLocally(originalInput, tasks, settings, now);
  }
  const top = rawParsed as Partial<ParsedCommand> & { actions?: unknown[] };

  // 1. Multi-action array mode (unlocks full compound reasoning across intents!)
  if (Array.isArray(top.actions) && top.actions.length > 0) {
    const validActions = top.actions
      .map((a) => normalizeActionItem(a, originalInput, tasks, settings, now))
      .filter((a): a is ParsedCommand => a !== null)
      .slice(0, 8);

    if (validActions.length > 0) {
      const primary = validActions[0];
      const extra = validActions.slice(1);
      const reply =
        typeof top.spokenReply === 'string' && top.spokenReply.trim()
          ? clampSafeText(top.spokenReply.trim(), 420)
          : primary.spokenReply;
      return {
        ...primary,
        actions: extra.length > 0 ? extra : undefined,
        spokenReply: reply,
        engine: 'gemini',
      };
    }
  }

  // 2. Salvage mixed legacy Gemini responses (e.g. intent="ripple_shift" PLUS non-empty tasks[], or tasks with action tags)
  const rawTasksArr = Array.isArray(top.tasks) ? top.tasks : [];
  const createDrafts: ParsedTaskDraft[] = [];
  const extraSalvaged: ParsedCommand[] = [];

  for (const entry of rawTasksArr) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as unknown as Record<string, unknown>;
    const itemAction = typeof item.action === 'string' ? item.action.toLowerCase() : '';
    if (itemAction === 'complete' || itemAction === 'delete' || itemAction === 'reschedule' || itemAction === 'skip_today') {
      const act = normalizeActionItem(
        {
          intent: itemAction,
          targetTaskId: item.targetTaskId,
          targetQuery: item.title || item.targetQuery,
          newStartIso: item.startIso || item.newStartIso,
          newEndIso: item.endIso || item.newEndIso,
          spokenReply: top.spokenReply,
        },
        originalInput,
        tasks,
        settings,
        now
      );
      if (act) extraSalvaged.push(act);
    } else {
      const draft = normalizeAiDraft(entry, settings, now);
      if (draft) createDrafts.push(draft);
    }
  }

  const normalizedPrimary = normalizeActionItem(top, originalInput, tasks, settings, now);

  if (normalizedPrimary && normalizedPrimary.intent !== 'create' && createDrafts.length > 0) {
    const createCmd = guardSingleCreateAction(createDrafts.slice(0, 25), top, originalInput, tasks, settings, now);
    if (createCmd) {
      return {
        ...createCmd,
        actions: [normalizedPrimary, ...extraSalvaged],
        spokenReply:
          typeof top.spokenReply === 'string' && top.spokenReply.trim()
            ? clampSafeText(top.spokenReply.trim(), 420)
            : createCmd.spokenReply,
        engine: 'gemini',
      };
    }
  }

  if (normalizedPrimary) {
    return extraSalvaged.length > 0
      ? { ...normalizedPrimary, actions: extraSalvaged }
      : normalizedPrimary;
  }

  if (extraSalvaged.length > 0) {
    const first = extraSalvaged[0];
    return {
      ...first,
      actions: extraSalvaged.slice(1).length > 0 ? extraSalvaged.slice(1) : undefined,
      spokenReply:
        typeof top.spokenReply === 'string' && top.spokenReply.trim()
          ? clampSafeText(top.spokenReply.trim(), 420)
          : first.spokenReply,
    };
  }

  return parseLocally(originalInput, tasks, settings, now);
}

export async function parseCommandWithAI(
  input: string,
  tasks: TaskItem[],
  settings: AppSettings,
  quickAlarms: QuickAlarmItem[] = []
): Promise<ParsedCommand> {
  const now = new Date();
  if (!hasAiCapability(settings.geminiApiKey)) {
    return parseLocally(input, tasks, settings, now);
  }

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  const compactTasks = tasks.slice(0, 60).map((t) => ({
    id: t.id,
    title: t.title,
    startIso: t.startIso,
    endIso: t.endIso,
    deadlineIso: t.deadlineIso,
    completed: t.completed,
    isFixed: Boolean(t.isFixed),
    hardAlarm: Boolean(t.hardAlarm),
    isBacklog: Boolean(t.isBacklog),
    personalKind: t.personalKind,
    progress: t.targetCount ? `${t.completedCount ?? 0}/${t.targetCount}` : undefined,
  }));

  const localIsoNow = formatLocalIsoWithOffset(now);
  const localOffsetOnly = localIsoNow.slice(-6);
  const systemPrompt = `You are Cadence, an elite human-like AI personal assistant, scheduler, and daily coach.
Current local datetime WITH offset: ${localIsoNow} (${format(now, 'EEEE, MMMM d, yyyy HH:mm')})
Timezone: ${tz} (UTC offset ${localOffsetOnly})
CRITICAL ISO FORMAT RULE: EVERY "startIso", "endIso", and "deadlineIso" MUST use the user's exact local offset (${localOffsetOnly}), e.g. "${localIsoNow}". NEVER convert local clock times into "Z" UTC!
Country holiday context: ${settings.country} (IN = India, Independence Day is Aug 15, Republic Day is Jan 26).
User's Saved Personal Routine & Energy Profile (ALWAYS respect automatically):
- Wake up time: ${settings.routineProfile.wakeTime}
- Core work/classes hours: ${settings.routineProfile.workStartTime} to ${settings.routineProfile.workEndTime}
- Peak cognitive focus hours (place deep/study tasks here when flexible): ${String(settings.routineProfile.peakStartHour).padStart(2, '0')}:00 to ${String(settings.routineProfile.peakEndHour).padStart(2, '0')}:00
- Wind-down / sleep time: ${settings.routineProfile.sleepTime}
- Personal routine notes: "${settings.routineProfile.personalNotes || 'None specified'}"

Default reminder lead time: ${settings.defaultReminderMinutes} minutes.
Feature flags:
- enableSmartScheduler = ${settings.enableSmartScheduler}
- enableSmartPrepSuggestions = ${settings.enableSmartPrepSuggestions}
- enableHardAlarms = ${settings.enableHardAlarms}

Existing calendar & Flex Queue tasks:
${JSON.stringify(compactTasks)}
Existing Clock quick alarms:
${JSON.stringify(quickAlarms.slice(0, 20))}

Capabilities & Rules:
1. COMPOUND MULTI-ACTION EXECUTION (MAX POWER):
   - If the user combines multiple requests in ONE command (e.g., "set alarms at 7am and 8am with math problems, mark gym done, move dentist to 5pm, and shift afternoon tasks 1 hour"), ALWAYS return an "actions" array with one item per action in order, plus a concise unified "spokenReply"!
   - You can combine ANY mix of: "create", "complete", "progress", "skip_today", "clear_completed", "delete", "reschedule" (use ONE action per moved task if reorganizing multiple tasks!), "ripple_shift", and "query".
2. EXPLICIT ALARM & MULTI-COMMAND TIME ACCURACY:
   - Never move explicit clock times/alarms! Preserve the EXACT spoken hour, minute, and AM/PM for each alarm.
   - If a spoken time has ALREADY PASSED today (before ${format(now, 'HH:mm')}) and no date was given, schedule it for TOMORROW.
   - Pure alarms ("alarm", "wake me up") use "isFixed": true, "alarmEnabled": true, and "reminderMinutes": 0.
3. MATH PROBLEM / HARD ALARM LOCK:
   - Whenever the user asks for "math", "math problem(s)", "puzzle", "hard alarm", "force wake", or "no snooze", ALWAYS set "hardAlarm": true, "isFixed": true, and "alarmEnabled": true on those alarms/tasks.
4. FLEX QUEUE & HUMAN COMMON SENSE:
   - Unscheduled quantity goals without clock time ("do 5 DSA questions today", "read 3 chapters") -> "isBacklog": true, "targetCount": N, "completedCount": 0.
   - Holidays ("make an Independence Day card") -> put holiday in "deadlineIso" and schedule prep 1–3 days before it.
   - Personal dates ("tomorrow is Mama's birthday") -> include "personalPromptCandidate": { "taskIndex": 0, "kind": "birthday"|"anniversary"|"bill"|"renewal"|"occasion", "title": "..." }.
5. SMART TIMETABLE & CONVERSATIONAL Q&A:
   - When asked a question ("am I free between 3 and 5?", "how is my week looking?", "suggest when to study 2 hrs"), return intent "query" with a genuinely helpful, specific answer citing exact times/gaps from the calendar in "spokenReply".
   - When creating flexible tasks with enableSmartScheduler=true, place them conflict-free around fixed tasks inside waking/peak hours and suggest optional prep/commute tasks inside "suggestedPrepTasks" (only when enableSmartPrepSuggestions=true).
   - Add helpful 2–4 item "checklist" arrays on prep-heavy tasks (trips, exams, projects).

Return ONLY valid JSON:
{
  "actions": [
    {
      "intent": "create" | "complete" | "progress" | "skip_today" | "clear_completed" | "delete" | "reschedule" | "ripple_shift" | "query",
      "tasks": [ /* required for create */ ],
      "suggestedPrepTasks": [ /* optional prep suggestions */ ],
      "personalPromptCandidate": { "taskIndex": 0, "kind": "birthday", "title": "..." },
      "targetTaskId": "exact id from Existing tasks for complete/progress/skip_today/delete/reschedule/query",
      "targetQuery": "task title fallback if needed",
      "progressDelta": 1,
      "overrideOnlyToday": false,
      "newStartIso": "ISO with ${localOffsetOnly}",
      "newEndIso": "ISO with ${localOffsetOnly}",
      "shiftMinutes": 30
    }
  ],
  "spokenReply": "smart, friendly, specific confirmation or answer"
}`;

  try {
    const rawJson = await callGeminiWithFallback({
      models: ['gemini-3.5-flash', 'gemini-3.5-flash-lite'],
      userApiKey: settings.geminiApiKey,
      timeoutMs: 18_000,
      payload: {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `User command: "${input}"` }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
          maxOutputTokens: 3200,
        },
      },
    });

    const rawParsed = parseModelJsonSafely(rawJson);
    return normalizeAndGuardAiCommand(rawParsed, input, tasks, settings, now);
  } catch {
    return parseLocally(input, tasks, settings, now);
  }
}

export async function parseScheduleImageWithAI(
  dataUrl: string,
  settings: AppSettings,
  anchorDate = new Date()
): Promise<ParsedTaskDraft[]> {
  if (!hasAiCapability(settings.geminiApiKey)) {
    throw new Error('AI service required to scan images. Configure an AI proxy URL or API key in Settings.');
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image encoding.');
  }
  const [, mimeType, base64Data] = match;

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  const prompt = `Extract every scheduled event, class, exam, appointment, deadline, or invitation from this image into JSON.
Reference local date: ${format(anchorDate, 'yyyy-MM-dd (EEEE)')}, Timezone: ${tz}.
If a recurring weekly timetable is shown (e.g. classes every Monday), set startIso to the next occurrence and set recurrenceRule (e.g. "RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=16").
Return ONLY a JSON object:
{
  "tasks": [
    {
      "title": "concise event title",
      "startIso": "ISO-8601 datetime",
      "endIso": "ISO-8601 datetime",
      "deadlineIso": "optional ISO-8601",
      "recurrenceRule": "optional RRULE",
      "recurrenceLabel": "optional short label",
      "location": "optional room or place",
      "category": "focus" | "routine" | "personal" | "deadline",
      "isFixed": boolean,
      "reasoning": "extracted from uploaded schedule image"
    }
  ]
}`;

  const rawJson = await callGeminiWithFallback({
    models: ['gemini-3.5-flash', 'gemini-3.5-flash-lite'],
    userApiKey: settings.geminiApiKey,
    timeoutMs: 22_000,
    payload: {
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
        maxOutputTokens: 3200,
      },
    },
  });

  const parsed = parseModelJsonSafely(rawJson) as { tasks?: unknown[] };
  const items = Array.isArray(parsed.tasks) ? parsed.tasks : [];

  return items
    .map((item) => normalizeAiDraft(item, settings, anchorDate))
    .filter((d): d is ParsedTaskDraft => d !== null)
    .slice(0, 40)
    .map((d) => ({
      ...d,
      reasoning: d.reasoning || 'Imported from schedule screenshot.',
    }));
}
