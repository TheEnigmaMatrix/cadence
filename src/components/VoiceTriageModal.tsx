import { format } from 'date-fns';
import { Calendar, Check, Heart, ListTodo, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ParsedTaskDraft, VoiceTriageItem } from '../types';

interface VoiceTriageModalProps {
  items: VoiceTriageItem[] | null;
  onCommit: (drafts: ParsedTaskDraft[]) => void;
  onClose: () => void;
}

const BUCKET_META = {
  calendar: { label: 'Calendar', icon: Calendar },
  flex: { label: 'Flex Queue', icon: ListTodo },
  personal: { label: 'Personal', icon: Heart },
} as const;

export function VoiceTriageModal({ items, onCommit, onClose }: VoiceTriageModalProps) {
  const [rows, setRows] = useState<VoiceTriageItem[]>([]);

  useEffect(() => {
    setRows(items ?? []);
  }, [items]);

  if (!items || items.length === 0) return null;

  const selectedCount = rows.filter((r) => r.selected).length;

  const toggleRow = (id: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)));
  };

  const setBucket = (id: string, bucket: 'calendar' | 'flex' | 'personal') => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        return {
          ...r,
          bucket,
          draft: {
            ...r.draft,
            isBacklog: bucket === 'flex',
            alarmEnabled: bucket !== 'flex',
            personalKind: bucket === 'personal' ? r.draft.personalKind || 'occasion' : undefined,
          },
        };
      })
    );
  };

  const handleSave = () => {
    const chosen = rows.filter((r) => r.selected).map((r) => r.draft);
    onCommit(chosen);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Voice Inbox Triage">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} color="var(--accent)" />
            <h3 className="modal-title">Voice Inbox Triage</h3>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <p className="modal-desc" style={{ marginBottom: 12 }}>
          Cadence sorted your mixed brain dump across Calendar, Flex Queue, and Personal. Reassign any bucket before saving:
        </p>

        <div className="triage-list">
          {rows.map((row) => (
            <div key={row.id} className={`triage-item ${row.selected ? '' : 'dimmed'}`}>
              <button
                type="button"
                className={`task-check ${row.selected ? 'done' : ''}`}
                onClick={() => toggleRow(row.id)}
                aria-label={row.selected ? 'Unselect item' : 'Select item'}
              >
                {row.selected && <Check size={12} />}
              </button>

              <div className="triage-main">
                <div className="triage-title">
                  <span>{row.draft.emoji || '📌'}</span>
                  <span>{row.draft.title}</span>
                </div>
                <div className="triage-meta mono">
                  {row.bucket === 'flex'
                    ? `Unscheduled${row.draft.targetCount ? ` · 0/${row.draft.targetCount}` : ''}`
                    : format(new Date(row.draft.startIso), 'EEE, MMM d · HH:mm')}
                  {row.draft.travelBufferMinutes ? ` · +${row.draft.travelBufferMinutes}m travel` : ''}
                </div>
              </div>

              <div className="triage-buckets">
                {(['calendar', 'flex', 'personal'] as const).map((b) => {
                  const Icon = BUCKET_META[b].icon;
                  return (
                    <button
                      key={b}
                      type="button"
                      className={`triage-bucket-btn ${row.bucket === b ? 'active' : ''}`}
                      onClick={() => setBucket(row.id, b)}
                      title={`Route to ${BUCKET_META[b].label}`}
                    >
                      <Icon size={11} />
                      <span>{BUCKET_META[b].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="modal-actions" style={{ marginTop: 14 }}>
          <button type="button" className="icon-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="icon-btn primary"
            disabled={selectedCount === 0}
            onClick={handleSave}
          >
            Save {selectedCount} Item{selectedCount === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}
