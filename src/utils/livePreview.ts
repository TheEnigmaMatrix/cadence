export interface LiveNlpHint {
  kind: 'date' | 'time' | 'repeat' | 'personal' | 'anchor';
  label: string;
}

export function extractLiveNlpHints(input: string): LiveNlpHint[] {
  const text = input.trim();
  if (text.length < 3) return [];

  const lower = text.toLowerCase();
  const hints: LiveNlpHint[] = [];

  if (/\bday after tomorrow\b/i.test(lower)) hints.push({ kind: 'date', label: 'Day after tomorrow' });
  else if (/\btomorrow\b/i.test(lower)) hints.push({ kind: 'date', label: 'Tomorrow' });
  else if (/\btoday\b|\btonight\b/i.test(lower)) hints.push({ kind: 'date', label: 'Today' });
  else if (/\bindependence day\b/i.test(lower)) hints.push({ kind: 'date', label: 'Before Aug 15' });
  else if (/\bchristmas\b/i.test(lower)) hints.push({ kind: 'date', label: 'Before Dec 25' });
  else {
    const wd = lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
    if (wd) {
      hints.push({ kind: 'date', label: wd[1].charAt(0).toUpperCase() + wd[1].slice(1) });
    }
  }

  const timeMatch = lower.match(/\b(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)|noon|midnight)\b/i);
  if (timeMatch) {
    hints.push({ kind: 'time', label: timeMatch[1].replace(/\./g, '').toUpperCase() });
  }

  const spanMatch = lower.match(/(?:for\s+(?:the\s+)?next|for)\s+([a-z0-9]+)\s+(days?|weeks?|months?)/i);
  if (spanMatch) {
    hints.push({ kind: 'repeat', label: `Repeat · ${spanMatch[1]} ${spanMatch[2]}` });
  } else if (/\b(every\s+day|everyday|daily|weekdays)\b/i.test(lower)) {
    hints.push({ kind: 'repeat', label: 'Recurring' });
  }

  if (/\b(birthday|bday)\b/i.test(lower)) hints.push({ kind: 'personal', label: 'Personal · Birthday' });
  else if (/\b(anniversary|wedding)\b/i.test(lower)) hints.push({ kind: 'personal', label: 'Personal · Anniversary' });
  else if (/\b(rent|bill|renewal)\b/i.test(lower)) hints.push({ kind: 'personal', label: 'Personal · Bill/Renewal' });

  if (/\b(dentist|doctor|flight|train|exam|interview|appointment)\b/i.test(lower)) {
    hints.push({ kind: 'anchor', label: 'Fixed + Hard Alarm' });
  }

  const qty = lower.match(/\b(\d+)\s+(?:dsa|leetcode|coding|math|aptitude)?\s*(?:questions?|problems?|chapters?|pages?|tasks?)\b/i);
  if (qty && !timeMatch) {
    hints.push({ kind: 'repeat', label: `Flex Queue · ${qty[1]}x` });
  }

  return hints.slice(0, 4);
}
