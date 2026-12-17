import { Check, Copy, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { AppSettings, TaskItem } from '../types';
import { computeFreeSlotsText } from '../utils/scheduling';

interface FreeSlotsModalProps {
  open: boolean;
  tasks: TaskItem[];
  settings: AppSettings;
  now: Date;
  onCopied: (msg: string) => void;
  onClose: () => void;
}

export function FreeSlotsModal({ open, tasks, settings, now, onCopied, onClose }: FreeSlotsModalProps) {
  const [daysCount, setDaysCount] = useState(5);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const { text, lines } = computeFreeSlotsText(tasks, settings, now, daysCount);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onCopied('Copied your free slots to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopied('Could not copy automatically — select the text above.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div className="brief-kicker">
              <Share2 size={13} />
              <span>Share Availability</span>
            </div>
            <h2 className="modal-title" style={{ marginTop: 3 }}>
              Your Free Slots
            </h2>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close free slots">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Based on {settings.routineProfile.wakeTime}–{settings.routineProfile.sleepTime} routine
          </span>
          <div className="segmented" style={{ marginBottom: 0 }}>
            {[3, 5, 7].map((d) => (
              <button
                key={d}
                type="button"
                className={daysCount === d ? 'active' : ''}
                onClick={() => setDaysCount(d)}
              >
                {d} days
              </button>
            ))}
          </div>
        </div>

        <div className="brief-list" style={{ maxHeight: 280, overflowY: 'auto' }}>
          {lines.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
              No open 45+ minute slots in the next {daysCount} days.
            </div>
          ) : (
            lines.map((line) => (
              <div key={line.dayLabel} className="brief-item" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{line.dayLabel}</span>
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {line.slots.join('  ·  ')}
                </span>
              </div>
            ))
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button type="button" className="icon-btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="icon-btn primary" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied!' : 'Copy for WhatsApp / Email'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
