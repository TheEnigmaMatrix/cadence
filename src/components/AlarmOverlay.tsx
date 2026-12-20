import { format } from 'date-fns';
import { BellRing, Check, Clock, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ActiveAlarm } from '../types';

interface AlarmOverlayProps {
  alarm: ActiveAlarm | null;
  onDismiss: () => void;
  onSnooze: (minutes: number) => void;
  onMarkDone: (taskId: string) => void;
}

export interface HardAlarmChallenge {
  a: number;
  b: number;
  answer: number;
  prompt: string;
}

export function buildHardAlarmChallenge(seed?: number): HardAlarmChallenge {
  const r1 = seed !== undefined ? (seed % 17) + 12 : Math.floor(Math.random() * 17) + 12;
  const r2 = seed !== undefined ? ((seed * 7) % 14) + 11 : Math.floor(Math.random() * 14) + 11;
  return {
    a: r1,
    b: r2,
    answer: r1 + r2,
    prompt: `${r1} + ${r2} = ?`,
  };
}

export function AlarmOverlay({ alarm, onDismiss, onSnooze, onMarkDone }: AlarmOverlayProps) {
  const [challenge, setChallenge] = useState<HardAlarmChallenge>(() => buildHardAlarmChallenge());
  const [answerInput, setAnswerInput] = useState('');

  useEffect(() => {
    if (!alarm) return;
    setChallenge(buildHardAlarmChallenge());
    setAnswerInput('');
  }, [alarm?.id]);

  if (!alarm) return null;

  const isHardLocked = Boolean(alarm.isHard);
  const solvedMath = isHardLocked && Number(answerInput.trim()) === challenge.answer;
  const canDismiss = !isHardLocked || solvedMath;

  return (
    <div className="alarm-overlay" role="alertdialog" aria-live="assertive">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isHardLocked ? <ShieldAlert size={18} color="#E8633F" /> : <BellRing size={18} color="#E8633F" />}
          <div>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.78 }}>
              {alarm.kind === 'hard_escalation'
                ? `HARD ALARM · ${alarm.minutesBefore}m before`
                : alarm.kind === 'pre_deadline'
                  ? `Heads up · ${alarm.minutesBefore}m before`
                  : alarm.kind === 'clock_alarm'
                    ? 'Clock Alarm'
                    : alarm.isHard
                      ? 'HARD ALARM · Starting Now'
                      : 'Task Alarm · Now'}
            </div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{alarm.title}</div>
            <div className="mono" style={{ fontSize: 11.5, opacity: 0.78, marginTop: 2 }}>
              Scheduled {format(new Date(alarm.scheduledForIso), 'EEE, MMM d · HH:mm')}
            </div>
          </div>
        </div>
        {canDismiss && (
          <button
            type="button"
            className="mini-icon-btn"
            style={{ color: 'inherit' }}
            onClick={onDismiss}
            aria-label="Close alarm"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {isHardLocked && (
        <div className="hard-alarm-challenge">
          <div style={{ fontSize: 11.5, opacity: 0.88 }}>
            Solve <strong className="mono">{challenge.prompt}</strong> to unlock &amp; silence:
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <input
              type="number"
              inputMode="numeric"
              className="alarm-math-input mono"
              value={answerInput}
              onChange={(e) => setAnswerInput(e.target.value)}
              placeholder="Answer"
              aria-label="Hard alarm math answer"
            />
            {canDismiss && (
              <button type="button" className="alarm-btn primary" onClick={onDismiss}>
                Unlock &amp; Stop
              </button>
            )}
          </div>
        </div>
      )}

      <div className="alarm-btn-row">
        <button
          type="button"
          className="alarm-btn primary"
          disabled={!canDismiss}
          style={!canDismiss ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
          onClick={() => onMarkDone(alarm.taskId)}
        >
          <Check size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Mark Done
        </button>
        <button
          type="button"
          className="alarm-btn"
          disabled={!canDismiss}
          style={!canDismiss ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
          onClick={() => onSnooze(10)}
        >
          <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Snooze 10m
        </button>
        <button
          type="button"
          className="alarm-btn"
          disabled={!canDismiss}
          style={!canDismiss ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
          onClick={onDismiss}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
