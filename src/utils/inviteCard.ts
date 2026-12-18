import { format } from 'date-fns';
import { CustomThemeConfig, TaskItem } from '../types';
import { downloadTextFile, exportTasksToIcs } from './ics';

export function buildInviteText(task: TaskItem): string {
  const start = new Date(task.startIso);
  const end = new Date(task.endIso);
  const header = `${task.emoji || '📅'} *${task.title}*`;
  const when = task.allDay
    ? `🗓️ ${format(start, 'EEEE, MMMM d, yyyy')} (All day)`
    : `🗓️ ${format(start, 'EEEE, MMM d, yyyy')} · ${format(start, 'h:mm a')} – ${format(end, 'h:mm a')}`;
  const lines = [header, when];
  if (task.location) lines.push(`📍 ${task.location}`);
  if (task.recurrenceLabel) lines.push(`🔁 ${task.recurrenceLabel}`);
  if (task.notes) lines.push(`📝 ${task.notes.slice(0, 140)}`);
  lines.push('', 'Add this to your calendar · Cadence');
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(task: TaskItem): string {
  return `https://wa.me/?text=${encodeURIComponent(buildInviteText(task))}`;
}

export function exportSingleEventIcs(task: TaskItem): void {
  const safeSlug = task.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'event';
  const ics = exportTasksToIcs([task]);
  downloadTextFile(`${safeSlug}.ics`, ics, 'text/calendar;charset=utf-8');
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderInviteCardToDataUrl(
  task: TaskItem,
  theme: CustomThemeConfig
): Promise<string> {
  const width = 960;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // Outer canvas background + subtle accent wash
  ctx.fillStyle = theme.canvas;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(width - 90, 80, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Inner card surface
  const cardX = 56;
  const cardY = 52;
  const cardW = width - 112;
  const cardH = height - 104;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = theme.surface;
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.28;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Left vertical accent stripe
  drawRoundedRect(ctx, cardX + 26, cardY + 34, 8, cardH - 68, 4);
  ctx.fillStyle = theme.accent;
  ctx.fill();

  // Brand tag at top
  ctx.fillStyle = theme.accent;
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CADENCE INVITE', cardX + 56, cardY + 62);

  if (task.category) {
    ctx.fillStyle = theme.text;
    ctx.globalAlpha = 0.55;
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(task.category.toUpperCase(), cardX + cardW - 150, cardY + 62);
    ctx.globalAlpha = 1;
  }

  // Event title with emoji badge
  const displayTitle = `${task.emoji || '📅'}  ${task.title}`;
  ctx.fillStyle = theme.text;
  ctx.font = '700 40px "Plus Jakarta Sans", Georgia, serif';
  const titleLines = wrapCanvasLines(ctx, displayTitle, cardW - 108, 2);
  let cursorY = cardY + 130;
  for (const line of titleLines) {
    ctx.fillText(line, cardX + 56, cursorY);
    cursorY += 50;
  }

  // Date & time pill
  const start = new Date(task.startIso);
  const end = new Date(task.endIso);
  const timeText = task.allDay
    ? `${format(start, 'EEEE, MMMM d, yyyy')} · All Day`
    : `${format(start, 'EEEE, MMM d, yyyy')}   ·   ${format(start, 'h:mm a')} – ${format(end, 'h:mm a')}`;

  cursorY += 16;
  drawRoundedRect(ctx, cardX + 56, cursorY, cardW - 112, 54, 14);
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.13;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = theme.text;
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(timeText, cardX + 78, cursorY + 35);
  cursorY += 86;

  // Location / Recurrence / Notes
  ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.82;
  if (task.location) {
    ctx.fillText(`📍  ${task.location}`, cardX + 56, cursorY);
    cursorY += 36;
  }
  if (task.recurrenceLabel) {
    ctx.fillText(`🔁  ${task.recurrenceLabel}`, cardX + 56, cursorY);
    cursorY += 36;
  }
  if (task.notes) {
    const noteLines = wrapCanvasLines(ctx, `📝  ${task.notes}`, cardW - 108, 2);
    for (const nl of noteLines) {
      ctx.fillText(nl, cardX + 56, cursorY);
      cursorY += 30;
    }
  }
  ctx.globalAlpha = 1;

  // Bottom footer bar
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.5;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('Save date or import .ics via Cadence Planner', cardX + 56, cardY + cardH - 34);
  ctx.globalAlpha = 1;

  return canvas.toDataURL('image/png');
}
