import { Maximize2, Minimize2, Pause, PieChart, Play, Plus, RotateCcw, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { AmbientSoundKind } from '../services/alarms';
import { TaskItem } from '../types';
import { formatClockSeconds } from './ClockModal';

export function describePieWedgePath(cx: number, cy: number, r: number, fraction: number): string {
  const clamped = Math.max(0.001, Math.min(0.9999, fraction));
  const angleRad = (clamped * 360 - 90) * (Math.PI / 180);
  const x = cx + r * Math.cos(angleRad);
  const y = cy + r * Math.sin(angleRad);
  const largeArc = clamped > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

interface FocusZenOverlayProps {
  open: boolean;
  presetMins: number;
  remainingSec: number;
  running: boolean;
  ambientSound: AmbientSoundKind;
  focusTasks: TaskItem[];
  linkedTaskId: string | null;
  onSelectLinkedTask: (id: string | null) => void;
  onToggleRunning: () => void;
  onReset: () => void;
  onChangeAmbient: (kind: AmbientSoundKind) => void;
  onIncrementLinkedProgress: (taskId: string) => void;
  onClose: () => void;
}

export function FocusZenOverlay({
  open,
  presetMins,
  remainingSec,
  running,
  ambientSound,
  focusTasks,
  linkedTaskId,
  onSelectLinkedTask,
  onToggleRunning,
  onReset,
  onChangeAmbient,
  onIncrementLinkedProgress,
  onClose,
}: FocusZenOverlayProps) {
  const [visualMode, setVisualMode] = useState<'ring' | 'pie'>('ring');
  if (!open) return null;

  const totalSec = Math.max(60, presetMins * 60);
  const progress = Math.max(0, Math.min(1, remainingSec / totalSec));
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const linkedTask = focusTasks.find((t) => t.id === linkedTaskId) || null;

  return (
    <div className="zen-overlay" role="dialog" aria-modal="true" aria-label="Zen Focus Timer">
      <div className="zen-card">
        <div className="zen-top-row">
          <span className="tour-badge">
            <Maximize2 size={12} />
            <span>Focus Zen Mode</span>
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`icon-btn ${visualMode === 'pie' ? 'accent-outline' : ''}`}
              onClick={() => setVisualMode((m) => (m === 'ring' ? 'pie' : 'ring'))}
              title="Toggle Ring / Visual Pie Time Timer"
            >
              <PieChart size={14} />
              <span>{visualMode === 'pie' ? 'Pie View' : 'Time Pie'}</span>
            </button>
            <button type="button" className="icon-btn" onClick={onClose} title="Exit Zen Mode">
              <Minimize2 size={14} />
              <span>Minimize</span>
            </button>
          </div>
        </div>

        <div className="zen-ring-wrap">
          <svg width="220" height="220" viewBox="0 0 220 220">
            {visualMode === 'pie' ? (
              <>
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="var(--bg-subtle)"
                  stroke="var(--border-hairline)"
                  strokeWidth="3"
                />
                {Array.from({ length: 12 }, (_, idx) => {
                  const a = (idx * 30 * Math.PI) / 180;
                  return (
                    <line
                      key={idx}
                      x1={110 + (radius - 10) * Math.sin(a)}
                      y1={110 - (radius - 10) * Math.cos(a)}
                      x2={110 + (radius - 2) * Math.sin(a)}
                      y2={110 - (radius - 2) * Math.cos(a)}
                      stroke="var(--border-strong)"
                      strokeWidth="1.5"
                    />
                  );
                })}
                {progress > 0.002 && (
                  <path
                    d={describePieWedgePath(110, 110, radius - 12, progress)}
                    fill="var(--accent-soft)"
                    stroke="var(--accent)"
                    strokeWidth="2"
                  />
                )}
              </>
            ) : (
              <>
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth="7"
                />
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 110 110)"
                  style={{ transition: 'stroke-dashoffset 0.6s linear' }}
                />
              </>
            )}
          </svg>
          <div className="zen-ring-center">
            <div className="zen-time mono">{formatClockSeconds(remainingSec)}</div>
            <div className="zen-sub">{running ? 'Stay locked in' : 'Ready when you are'}</div>
          </div>
        </div>

        <div style={{ width: '100%', maxWidth: 340 }}>
          <select
            className="select-input"
            value={linkedTaskId || ''}
            onChange={(e) => onSelectLinkedTask(e.target.value || null)}
            aria-label="Link a task to this focus session"
          >
            <option value="">No linked task (general focus)</option>
            {focusTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
                {t.targetCount ? ` (${t.completedCount ?? 0}/${t.targetCount})` : ''}
              </option>
            ))}
          </select>
        </div>

        {linkedTask?.targetCount && (
          <button
            type="button"
            className="icon-btn accent-outline"
            onClick={() => onIncrementLinkedProgress(linkedTask.id)}
          >
            <Plus size={14} />
            <span>
              Log +1 ({linkedTask.completedCount ?? 0}/{linkedTask.targetCount})
            </span>
          </button>
        )}

        <div className="clock-controls">
          <button type="button" className="icon-btn primary" onClick={onToggleRunning}>
            {running ? <Pause size={15} /> : <Play size={15} />}
            <span>{running ? 'Pause' : 'Start Focus'}</span>
          </button>
          <button type="button" className="icon-btn" onClick={onReset}>
            <RotateCcw size={15} />
            <span>Reset</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Volume2 size={13} color="var(--text-muted)" />
          <div className="segmented" style={{ marginBottom: 0 }}>
            {(
              [
                { id: 'off', label: 'Silent' },
                { id: 'brown', label: 'Brown' },
                { id: 'rain', label: 'Rain' },
                { id: 'cafe', label: 'Café' },
                { id: 'fire', label: 'Fire' },
              ] as Array<{ id: AmbientSoundKind; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={ambientSound === opt.id ? 'active' : ''}
                onClick={() => onChangeAmbient(opt.id)}
                style={{ fontSize: 11.5, padding: '3px 9px' }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
