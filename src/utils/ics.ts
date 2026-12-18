import { TaskItem } from '../types';

function formatIcsUtc(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function unescapeIcsText(value: string): string {
  return value.replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

function parseIcsDate(raw: string): { date: Date; allDay: boolean } | null {
  const val = raw.trim();
  if (/^\d{8}$/.test(val)) {
    const y = Number(val.slice(0, 4));
    const m = Number(val.slice(4, 6)) - 1;
    const d = Number(val.slice(6, 8));
    return { date: new Date(y, m, d, 9, 0, 0), allDay: true };
  }
  const match = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!match) return null;
  const [, yr, mo, dy, hr, mn, sc, z] = match;
  if (z === 'Z') {
    return {
      date: new Date(Date.UTC(Number(yr), Number(mo) - 1, Number(dy), Number(hr), Number(mn), Number(sc))),
      allDay: false,
    };
  }
  return {
    date: new Date(Number(yr), Number(mo) - 1, Number(dy), Number(hr), Number(mn), Number(sc)),
    allDay: false,
  };
}

export function exportTasksToIcs(tasks: TaskItem[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence Planner//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const t of tasks) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${t.id}@cadence.local`);
    lines.push(`DTSTAMP:${formatIcsUtc(new Date().toISOString())}`);
    lines.push(`DTSTART:${formatIcsUtc(t.startIso)}`);
    lines.push(`DTEND:${formatIcsUtc(t.endIso)}`);
    lines.push(`SUMMARY:${escapeIcsText(t.completed ? `✓ ${t.title}` : t.title)}`);
    const descParts = [
      t.notes,
      t.checklist?.length ? t.checklist.map((c) => `${c.done ? '[x]' : '[ ]'} ${c.text}`).join('\n') : '',
      t.reasoning,
    ].filter(Boolean);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n\n'))}`);
    }
    if (t.recurrenceRule) {
      lines.push(t.recurrenceRule.startsWith('RRULE:') ? t.recurrenceRule : `RRULE:${t.recurrenceRule}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function parseIcsToTasks(icsContent: string, defaultReminderMinutes = 15): TaskItem[] {
  if (typeof icsContent !== 'string' || icsContent.length > 5_000_000) return [];
  // Unfold RFC 5545 folded lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, '');
  const rawLines = unfolded.split(/\r?\n/);

  const imported: TaskItem[] = [];
  let inEvent = false;
  let current: Record<string, string> = {};

  for (const line of rawLines) {
    if (imported.length >= 1000) break;
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      const summary = current.SUMMARY ? unescapeIcsText(current.SUMMARY) : '(Imported Event)';
      const parsedStart = current.DTSTART ? parseIcsDate(current.DTSTART) : null;
      if (parsedStart) {
        const parsedEnd = current.DTEND ? parseIcsDate(current.DTEND) : null;
        const endDate = parsedEnd
          ? parsedEnd.date
          : new Date(parsedStart.date.getTime() + 60 * 60_000);
        const rrule = current.RRULE ? `RRULE:${current.RRULE.replace(/^RRULE:/i, '').slice(0, 120)}` : undefined;
        imported.push({
          id: `ics-${Date.now()}-${imported.length}-${Math.random().toString(36).slice(2, 5)}`,
          title: summary.replace(/^✓\s*/, '').slice(0, 240),
          notes: current.DESCRIPTION ? unescapeIcsText(current.DESCRIPTION).slice(0, 2000) : undefined,
          startIso: parsedStart.date.toISOString(),
          endIso: endDate.toISOString(),
          allDay: parsedStart.allDay,
          recurrenceRule: rrule,
          recurrenceLabel: rrule ? 'Imported recurring' : undefined,
          reminderMinutes: defaultReminderMinutes,
          alarmEnabled: true,
          completed: summary.startsWith('✓ '),
          source: 'local',
          category: rrule ? 'routine' : 'personal',
        });
      }
      continue;
    }
    if (inEvent) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const keyPart = line.slice(0, colonIdx).split(';')[0].toUpperCase();
        const valPart = line.slice(colonIdx + 1);
        current[keyPart] = valPart;
      }
    }
  }

  return imported;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
