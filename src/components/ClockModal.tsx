import { format } from 'date-fns';
import { BellPlus, Flag, Maximize2, Pause, Play, RotateCcw, Timer, Volume2, Watch, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AmbientSoundKind } from '../services/alarms';

type ClockTab = 'pomodoro' | 'stopwatch' | 'alarm';

interface ClockModalProps {
  open: boolean;
  now: Date;
  presetMins: number;
  timerRemainingSec: number;
  timerRunning: boolean;
  ambientSound: AmbientSoundKind;
  onSelectPreset: (mins: number) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onChangeAmbientSound: (kind: AmbientSoundKind) => void;
  onOpenZenMode: () => void;
  quickAlarms: Array<{ id: string; time: string; label: string; hardAlarm?: boolean }>;
  onAddQuickAlarm: (time: string, label: string, hardAlarm?: boolean) => void;
  onRemoveQuickAlarm: (id: string) => void;
  onClose: () => void;
}

export function formatClockSeconds(totalSecs: number): string {
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ClockModal({
  open,
  now,
  presetMins,
  timerRemainingSec,
  timerRunning,
  ambientSound,
  onSelectPreset,
  onToggleTimer,
  onResetTimer,
  onChangeAmbientSound,
  onOpenZenMode,
  quickAlarms,
  onAddQuickAlarm,
  onRemoveQuickAlarm,
  onClose,
}: ClockModalProps) {
  const [tab, setTab] = useState<ClockTab>('pomodoro');

  // Stopwatch state
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);

  // Quick Alarm state
  const [alarmTime, setAlarmTime] = useState('07:00');
  const [alarmLabel, setAlarmLabel] = useState('Quick Alarm');
  const [alarmHard, setAlarmHard] = useState(true);

  useEffect(() => {
    if (!swRunning) return;
    const startedAt = Date.now() - swMs;
    const id = window.setInterval(() => {
      setSwMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [swRunning]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const swSeconds = Math.floor(swMs / 1000);
  const swTenths = Math.floor((swMs % 1000) / 100);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {format(now, 'EEEE, MMM d · HH:mm:ss')}
            </div>
            <h2 className="modal-title" style={{ marginTop: 2 }}>
              Clock &amp; Focus
            </h2>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close clock">
            <X size={18} />
          </button>
        </div>

        <div className="segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <button type="button" className={tab === 'pomodoro' ? 'active' : ''} onClick={() => setTab('pomodoro')}>
            <Timer size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            Pomodoro
          </button>
          <button type="button" className={tab === 'stopwatch' ? 'active' : ''} onClick={() => setTab('stopwatch')}>
            <Watch size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            Stopwatch
          </button>
          <button type="button" className={tab === 'alarm' ? 'active' : ''} onClick={() => setTab('alarm')}>
            <BellPlus size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            Alarm
          </button>
        </div>

        {tab === 'pomodoro' && (
          <div className="clock-pane">
            <div className="clock-big-readout mono">{formatClockSeconds(timerRemainingSec)}</div>

            <div className="clock-preset-row">
              {[
                { label: '25m Focus', mins: 25 },
                { label: '5m Break', mins: 5 },
                { label: '15m Sprint', mins: 15 },
                { label: '50m Deep', mins: 50 },
              ].map((p) => (
                <button
                  key={p.mins}
                  type="button"
                  className={`icon-btn ${presetMins === p.mins ? 'accent-outline' : ''}`}
                  onClick={() => onSelectPreset(p.mins)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="clock-controls">
              <button type="button" className="icon-btn primary" onClick={onToggleTimer}>
                {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                <span>{timerRunning ? 'Pause' : 'Start Timer'}</span>
              </button>
              <button type="button" className="icon-btn" onClick={onResetTimer}>
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  onClose();
                  onOpenZenMode();
                }}
                title="Expand full-screen Focus Zen ring"
              >
                <Maximize2 size={14} />
                <span>Zen View</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
              <Volume2 size={13} color="var(--text-muted)" />
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Focus soundscape:</span>
              <div className="segmented" style={{ marginBottom: 0 }}>
                {(['off', 'brown', 'rain'] as AmbientSoundKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={ambientSound === kind ? 'active' : ''}
                    onClick={() => onChangeAmbientSound(kind)}
                    style={{ fontSize: 11.5, padding: '3px 9px' }}
                  >
                    {kind === 'off' ? 'Off' : kind === 'brown' ? 'Brown Noise' : 'Soft Rain'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'stopwatch' && (
          <div className="clock-pane">
            <div className="clock-big-readout mono">
              {formatClockSeconds(swSeconds)}.<span style={{ fontSize: 28, opacity: 0.65 }}>{swTenths}</span>
            </div>

            <div className="clock-controls">
              <button type="button" className="icon-btn primary" onClick={() => setSwRunning((r) => !r)}>
                {swRunning ? <Pause size={14} /> : <Play size={14} />}
                <span>{swRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                disabled={!swRunning}
                onClick={() => setLaps((prev) => [swMs, ...prev])}
              >
                <Flag size={14} />
                <span>Lap</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setSwRunning(false);
                  setSwMs(0);
                  setLaps([]);
                }}
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            </div>

            {laps.length > 0 && (
              <div className="clock-laps">
                {laps.map((lapMs, idx) => (
                  <div key={idx} className="clock-lap-row mono">
                    <span>Lap {laps.length - idx}</span>
                    <span>
                      {formatClockSeconds(Math.floor(lapMs / 1000))}.{Math.floor((lapMs % 1000) / 100)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'alarm' && (
          <div className="clock-pane" style={{ alignItems: 'stretch' }}>
            <div className="modal-grid-alarm">
              <input
                type="time"
                className="text-input mono"
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
              />
              <input
                type="text"
                className="text-input"
                value={alarmLabel}
                onChange={(e) => setAlarmLabel(e.target.value)}
                placeholder="Alarm label"
              />
              <button
                type="button"
                className="icon-btn primary"
                onClick={() => {
                  onAddQuickAlarm(alarmTime, alarmLabel.trim() || 'Quick Alarm', alarmHard);
                }}
              >
                Set
              </button>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                color: 'var(--text-secondary)',
                marginTop: 8,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={alarmHard}
                onChange={(e) => setAlarmHard(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Require Math Problem unlock (Hard Alarm)</span>
            </label>

            {quickAlarms.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center', padding: 18 }}>
                No standalone clock alarms set yet.
              </div>
            ) : (
              <div className="brief-list" style={{ marginTop: 10 }}>
                {quickAlarms.map((qa) => (
                  <div key={qa.id} className="brief-item">
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {qa.time}
                    </span>
                    <span className="brief-item-title">{qa.label}</span>
                    {(qa.hardAlarm ?? true) && (
                      <span className="meta-chip deadline" style={{ fontSize: 10 }}>
                        Math Lock
                      </span>
                    )}
                    <button type="button" className="mini-icon-btn" onClick={() => onRemoveQuickAlarm(qa.id)}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
