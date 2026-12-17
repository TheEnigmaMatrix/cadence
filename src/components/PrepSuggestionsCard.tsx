import { format } from 'date-fns';
import { Check, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ParsedTaskDraft } from '../types';

interface PrepSuggestionsCardProps {
  suggestions: ParsedTaskDraft[];
  onAccept: (selected: ParsedTaskDraft[]) => void;
  onDismiss: () => void;
}

export function PrepSuggestionsCard({ suggestions, onAccept, onDismiss }: PrepSuggestionsCardProps) {
  const [checkedIndices, setCheckedIndices] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    setCheckedIndices(new Set(suggestions.map((_, idx) => idx)));
  }, [suggestions]);

  if (suggestions.length === 0) return null;

  const toggleIndex = (idx: number) => {
    setCheckedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const selectedItems = suggestions.filter((_, idx) => checkedIndices.has(idx));

  return (
    <div className="prep-card" role="region" aria-label="Smart prep suggestions">
      <div className="prep-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
          <Sparkles size={14} color="var(--accent)" />
          <span>Smart Prep &amp; Buffer — Should I also add these?</span>
        </div>
        <button type="button" className="mini-icon-btn" onClick={onDismiss} aria-label="Skip prep suggestions">
          <X size={14} />
        </button>
      </div>

      <div className="prep-list">
        {suggestions.map((item, idx) => {
          const isChecked = checkedIndices.has(idx);
          return (
            <label key={`${item.title}-${idx}`} className="prep-item">
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleIndex(idx)}
                style={{ accentColor: 'var(--accent)', marginTop: 2 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{item.title}</span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0 }}>
                    {format(new Date(item.startIso), 'MMM d · HH:mm')}
                  </span>
                </div>
                {item.reasoning && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{item.reasoning}</div>
                )}
              </div>
            </label>
          );
        })}
      </div>

      <div className="prep-actions">
        <button type="button" className="icon-btn" onClick={onDismiss}>
          No thanks
        </button>
        <button
          type="button"
          className="icon-btn primary"
          disabled={selectedItems.length === 0}
          onClick={() => onAccept(selectedItems)}
        >
          <Check size={13} />
          <span>Add Selected ({selectedItems.length})</span>
        </button>
      </div>
    </div>
  );
}
