import { ActiveAlarm, AlarmTone, TaskItem } from '../types';
import { occursOnDate, projectTaskToDate } from '../utils/recurrence';

let sharedAudioCtx: AudioContext | null = null;
let ringIntervalId: number | null = null;
let ambientSourceNode: AudioNode | null = null;
let ambientGainNode: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export type AmbientSoundKind = 'off' | 'brown' | 'rain' | 'cafe' | 'fire';

export function startAmbientFocusSound(kind: AmbientSoundKind): void {
  stopAmbientFocusSound();
  if (kind === 'off') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const bufferSize = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let lastOut = 0;
  let warmOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    if (kind === 'brown') {
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.0;
    } else if (kind === 'rain') {
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = (lastOut * 1.4 + white * 0.15) * 0.7;
    } else if (kind === 'cafe') {
      // Soft ambient room murmur with gentle swell
      lastOut = (lastOut + 0.045 * white) / 1.045;
      const swell = 0.65 + 0.35 * Math.sin(i / (ctx.sampleRate * 0.45));
      data[i] = lastOut * 2.2 * swell;
    } else {
      // Warm fireplace rumble with subtle crisp crackles
      warmOut = (warmOut + 0.018 * white) / 1.018;
      const crackle = Math.random() < 0.0018 ? (Math.random() * 2 - 1) * 0.75 : 0;
      data[i] = warmOut * 2.6 + crackle;
    }
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value =
    kind === 'brown' ? 380 : kind === 'cafe' ? 580 : kind === 'fire' ? 760 : 1400;

  const gain = ctx.createGain();
  gain.gain.value = kind === 'brown' ? 0.12 : kind === 'cafe' ? 0.09 : kind === 'fire' ? 0.1 : 0.07;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();

  ambientSourceNode = src;
  ambientGainNode = gain;
}

export function stopAmbientFocusSound(): void {
  try {
    (ambientSourceNode as AudioBufferSourceNode | null)?.stop?.();
    ambientSourceNode?.disconnect();
    ambientGainNode?.disconnect();
  } catch {
    // ignore
  }
  ambientSourceNode = null;
  ambientGainNode = null;
}

function playNote(ctx: AudioContext, freq: number, delaySec: number, durationSec: number, gainPeak: number) {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playCompletionTick(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playNote(ctx, 659.25, 0, 0.08, 0.07);
  playNote(ctx, 987.77, 0.045, 0.11, 0.06);
}

export type UiSoundKind = 'add' | 'remove' | 'sparkle' | 'tick';

export function playUiSound(kind: UiSoundKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (kind === 'tick') {
    playCompletionTick(true);
  } else if (kind === 'add') {
    playNote(ctx, 523.25, 0, 0.12, 0.06);
    playNote(ctx, 783.99, 0.06, 0.16, 0.06);
  } else if (kind === 'remove') {
    playNote(ctx, 392, 0, 0.09, 0.06);
    playNote(ctx, 293.66, 0.05, 0.11, 0.05);
  } else if (kind === 'sparkle') {
    playNote(ctx, 587.33, 0, 0.14, 0.06);
    playNote(ctx, 739.99, 0.06, 0.15, 0.06);
    playNote(ctx, 880, 0.12, 0.22, 0.06);
  }
}

export function playAlarmBurst(tone: AlarmTone, urgent = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (urgent) {
    // Persistent hard-alarm double pulse
    playNote(ctx, 880, 0, 0.25, 0.24);
    playNote(ctx, 1046.5, 0.26, 0.25, 0.24);
    playNote(ctx, 880, 0.56, 0.25, 0.24);
    playNote(ctx, 1046.5, 0.82, 0.4, 0.24);
    return;
  }

  if (tone === 'chime') {
    playNote(ctx, 523.25, 0, 0.45, 0.16);
    playNote(ctx, 659.25, 0.14, 0.45, 0.15);
    playNote(ctx, 783.99, 0.28, 0.55, 0.14);
    playNote(ctx, 1046.5, 0.42, 0.75, 0.12);
  } else if (tone === 'pulse') {
    playNote(ctx, 440, 0, 0.22, 0.18);
    playNote(ctx, 440, 0.28, 0.22, 0.18);
    playNote(ctx, 587.33, 0.56, 0.4, 0.18);
  } else {
    playNote(ctx, 880, 0, 0.8, 0.18);
    playNote(ctx, 1318.5, 0.02, 0.7, 0.08);
  }
}

export function startAlarmRinging(tone: AlarmTone, urgent = false): void {
  stopAlarmRinging();
  playAlarmBurst(tone, urgent);
  ringIntervalId = window.setInterval(() => {
    playAlarmBurst(tone, urgent);
  }, urgent ? 2000 : 3200);
}

export function stopAlarmRinging(): void {
  if (ringIntervalId !== null) {
    window.clearInterval(ringIntervalId);
    ringIntervalId = null;
  }
}

export async function unlockAlarmAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.03);
    return ctx.state === 'running' || true;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showSystemNotification(title: string, body: string): void {
  if (typeof window === 'undefined') return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const tag = `cadence-${title}`.slice(0, 64);
  try {
    const notif = new Notification(title, {
      body,
      icon: '/pwa-192.png',
      tag,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      notif.close();
    };
    return;
  } catch {
    // Mobile/iOS Home Screen PWAs & some Chromium builds require ServiceWorkerRegistration.showNotification
  }
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: '/pwa-192.png',
            badge: '/pwa-192.png',
            tag,
          })
        )
        .catch(() => {});
    }
  } catch {
    // ignore
  }
}

export interface UpcomingAlarmPreview {
  id: string;
  taskId: string;
  title: string;
  scheduledForIso: string;
  triggerMs: number;
  minutesBefore?: number;
  kind: 'hard_escalation' | 'pre_deadline' | 'start_time';
  isHard: boolean;
}

interface AlarmTriggerSpec {
  kind: 'hard_escalation' | 'pre_deadline' | 'start_time';
  triggerMs: number;
  minutesBefore?: number;
  key: string;
  isHard: boolean;
}

function buildTaskAlarmTriggers(task: TaskItem, enableHardAlarms: boolean): AlarmTriggerSpec[] {
  if (!task.alarmEnabled || task.completed || task.isBacklog) return [];
  const startMs = new Date(task.startIso).getTime();
  if (Number.isNaN(startMs)) return [];

  const specs: AlarmTriggerSpec[] = [];
  if (enableHardAlarms && task.hardAlarm) {
    for (const mins of [60, 30, 10]) {
      specs.push({
        kind: 'hard_escalation',
        triggerMs: startMs - mins * 60_000,
        minutesBefore: mins,
        key: `${task.id}::hard::${task.startIso}::${mins}`,
        isHard: true,
      });
    }
  } else if (task.reminderMinutes > 0) {
    specs.push({
      kind: 'pre_deadline',
      triggerMs: startMs - task.reminderMinutes * 60_000,
      minutesBefore: task.reminderMinutes,
      key: `${task.id}::pre::${task.startIso}::${task.reminderMinutes}`,
      isHard: false,
    });
  }

  specs.push({
    kind: 'start_time',
    triggerMs: startMs,
    key: `${task.id}::start::${task.startIso}`,
    isHard: Boolean(enableHardAlarms && task.hardAlarm),
  });
  return specs;
}

export function getUpcomingAlarmSummary(
  tasks: TaskItem[],
  nowMs = Date.now(),
  enableHardAlarms = true,
  limit = 4
): UpcomingAlarmPreview[] {
  const results: UpcomingAlarmPreview[] = [];
  const seen = new Set<string>();
  const baseDate = new Date(nowMs);

  for (const rawTask of tasks) {
    if (!rawTask.alarmEnabled || rawTask.completed || rawTask.isBacklog) continue;

    const candidates: TaskItem[] = [];
    if (rawTask.recurrenceRule) {
      for (let offset = 0; offset <= 2; offset++) {
        const day = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offset);
        if (occursOnDate(rawTask, day)) {
          candidates.push(projectTaskToDate(rawTask, day));
        }
      }
    } else {
      candidates.push(rawTask);
    }

    for (const task of candidates) {
      if (task.completed) continue;
      for (const spec of buildTaskAlarmTriggers(task, enableHardAlarms)) {
        if (spec.triggerMs > nowMs && !seen.has(spec.key)) {
          seen.add(spec.key);
          results.push({
            id: spec.key,
            taskId: task.id,
            title: task.title,
            scheduledForIso: task.startIso,
            triggerMs: spec.triggerMs,
            minutesBefore: spec.minutesBefore,
            kind: spec.kind,
            isHard: spec.isHard,
          });
        }
      }
    }
  }

  results.sort((a, b) => a.triggerMs - b.triggerMs);
  return results.slice(0, limit);
}

export function findDueAlarms(
  tasks: TaskItem[],
  firedKeys: Set<string>,
  nowMs = Date.now(),
  enableHardAlarms = true
): ActiveAlarm[] {
  const due: ActiveAlarm[] = [];
  const nowDate = new Date(nowMs);

  for (const rawTask of tasks) {
    if (!rawTask.alarmEnabled) continue;

    // Project recurring habits onto today so daily alarms fire properly
    const task = rawTask.recurrenceRule
      ? occursOnDate(rawTask, nowDate)
        ? projectTaskToDate(rawTask, nowDate)
        : null
      : rawTask;

    if (!task || task.completed) continue;

    for (const spec of buildTaskAlarmTriggers(task, enableHardAlarms)) {
      if (!firedKeys.has(spec.key) && nowMs >= spec.triggerMs && nowMs < spec.triggerMs + 90_000) {
        firedKeys.add(spec.key);
        due.push({
          id: spec.key,
          taskId: task.id,
          title: task.title,
          kind: spec.kind,
          scheduledForIso: task.startIso,
          deadlineIso: task.deadlineIso,
          minutesBefore: spec.minutesBefore,
          isHard: spec.isHard,
        });
      }
    }
  }

  return due;
}
