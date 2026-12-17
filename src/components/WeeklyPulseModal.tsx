import { Award, Flame, Sparkles, TrendingUp, X } from 'lucide-react';
import { AppSettings, TaskCategory, TaskItem } from '../types';
import { analyzeEnergyPatterns, computeWeeklySummary } from '../utils/scheduling';

interface WeeklyPulseModalProps {
  open: boolean;
  tasks: TaskItem[];
  settings: AppSettings;
  onApplyPeakHours: (peakStart: number, peakEnd: number) => void;
  onClose: () => void;
}

const CAT_META: Array<{ key: TaskCategory; label: string; colorVar: string }> = [
  { key: 'focus', label: 'Focus', colorVar: 'var(--cat-focus, var(--text-primary))' },
  { key: 'routine', label: 'Routines', colorVar: 'var(--cat-routine, var(--success))' },
  { key: 'personal', label: 'Personal', colorVar: 'var(--cat-personal, var(--warning))' },
  { key: 'deadline', label: 'Urgent', colorVar: 'var(--cat-deadline, var(--accent))' },
];

export function WeeklyPulseModal({
  open,
  tasks,
  settings,
  onApplyPeakHours,
  onClose,
}: WeeklyPulseModalProps) {
  if (!open) return null;

  const summary = computeWeeklySummary(tasks);
  const insight = analyzeEnergyPatterns(tasks, settings);
  const totalHrs = Object.values(summary.categoryHours).reduce((a, b) => a + b, 0);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Weekly Pulse">
      <div className="modal-card" style={{ maxWidth: 520 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={16} color="var(--accent)" />
            <h3 className="modal-title">Weekly Pulse · Last 7 Days</h3>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="pulse-hero">
          <div style={{ position: 'relative', width: 112, height: 112, flexShrink: 0 }}>
            <svg width="112" height="112" viewBox="0 0 112 112">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="var(--border-hairline)"
                strokeWidth="12"
              />
              {totalHrs > 0 &&
                CAT_META.map((cat) => {
                  const hrs = summary.categoryHours[cat.key];
                  if (hrs <= 0) return null;
                  const frac = hrs / totalHrs;
                  const segLen = frac * circumference;
                  const offset = circumference - cumulative * circumference;
                  cumulative += frac;
                  return (
                    <circle
                      key={cat.key}
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke={cat.colorVar}
                      strokeWidth="12"
                      strokeDasharray={`${segLen} ${circumference - segLen}`}
                      strokeDashoffset={offset}
                      transform="rotate(-90 56 56)"
                    />
                  );
                })}
            </svg>
            <div className="pulse-donut-center">
              <span className="mono" style={{ fontSize: 17, fontWeight: 700 }}>
                {summary.completionRate}%
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Done</span>
            </div>
          </div>

          <div style={{ flex: 1, display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {summary.totalDone} of {summary.totalPlanned} planned blocks completed
            </div>
            <div className="pulse-cat-grid">
              {CAT_META.map((cat) => (
                <div key={cat.key} className="pulse-cat-row">
                  <span className="legend-dot" style={{ background: cat.colorVar }} />
                  <span>{cat.label}</span>
                  <strong className="mono">{summary.categoryHours[cat.key]}h</strong>
                </div>
              ))}
            </div>
            {summary.travelHours > 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Protected <span className="mono">{summary.travelHours}h</span> of commute buffer time.
              </div>
            )}
          </div>
        </div>

        {summary.bestStreak > 0 && (
          <div className="pulse-streak-banner">
            <Flame size={15} color="var(--accent)" />
            <span>
              Top active habit streak: <strong>{summary.bestStreak} days</strong> on “{summary.bestStreakTitle}”
            </span>
          </div>
        )}

        {insight && (
          <div className="pulse-insight-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 12.5 }}>
              <Sparkles size={14} color="var(--accent)" />
              <span>Self-Learning Routine Suggestion</span>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '4px 0 10px' }}>
              {insight.summary}
            </p>
            <button
              type="button"
              className="icon-btn primary"
              onClick={() => {
                onApplyPeakHours(insight.recommendedPeakStart, insight.recommendedPeakEnd);
                onClose();
              }}
            >
              <Award size={14} />
              <span>Update Peak Hours Now</span>
            </button>
          </div>
        )}

        <div className="modal-actions" style={{ marginTop: 14 }}>
          <button type="button" className="icon-btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
