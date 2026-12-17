import { format } from 'date-fns';
import { BellRing, Check, Clock, ShieldAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!alarm) return;
    setChallenge(buildHardAlarmChallenge());
    setAnswerInput('');
    setHoldProgress(0);
  }, [alarm?.id]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    };
  }, []);

  if (!alarm) return null;

  const isHardLocked = Boolean(alarm.isHard);
  const solvedMath = isHardLocked && Number(answerInput.trim()) === challenge.answer;
  const canDismiss = !isHardLocked || solvedMath;

  const startHold = () => {
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    const start = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / 1400) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
        onDismiss();
      }
    }, 40);
  };

  const stopHold = () => {
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = null;
    setHoldProgress(0);
  };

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
            Solve <strong className="mono">{challenge.prompt}</strong> or hold to dismiss:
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
            <button
              type="button"
              className="alarm-btn"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              style={{
                flex: 1,
                background:
                  holdProgress > 0
                    ? `linear-gradient(90deg, rgba(232,99,63,0.7) ${holdProgress}%, rgba(255,255,255,0.14) ${holdProgress}%)`
                    : undefined,
              }}
            >
              {holdProgress > 0 ? `Holding ${Math.round(holdProgress)}%` : 'Hold 1.5s to Unlock'}
            </button>
          </div>
        </div>
      )}

      <div className="alarm-btn-row">
        <button type="button" className="alarm-btn primary" onClick={() => onMarkDone(alarm.taskId)}>
          <Check size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Mark Done
        </button>
        <button type="button" className="alarm-btn" onClick={() => onSnooze(10)}>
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
