import { format } from 'date-fns';
import { Calendar, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TaskItem } from '../types';

interface SearchModalProps {
  open: boolean;
  tasks: TaskItem[];
  onSelectTaskDate: (task: TaskItem) => void;
  onClose: () => void;
}

export function SearchModal({ open, tasks, onSelectTaskDate, onClose }: SearchModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matches = tasks
    .filter((t) => {
      if (!q) return true;
      const hay = [
        t.title,
        t.notes || '',
        t.reasoning || '',
        ...(t.checklist || []).map((c) => c.text),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime())
    .slice(0, 20);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="search-input-row">
          <Search size={16} color="var(--text-muted)" />
          <input
            type="text"
            className="search-bare-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, notes, checklist steps, or dates…"
            autoFocus
          />
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close search">
            <X size={16} />
          </button>
        </div>

        <div className="search-results">
          {matches.length === 0 ? (
            <div style={{ padding: '24px 8px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No matching events found.
            </div>
          ) : (
            matches.map((task) => (
              <button
                key={task.id}
                type="button"
                className="search-result-row"
                onClick={() => {
                  onSelectTaskDate(task);
                  onClose();
                }}
              >
                <Calendar size={14} color="var(--accent)" />
                <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <div className={`search-result-title ${task.completed ? 'checklist-done-text' : ''}`}>
                    {task.title}
                  </div>
                  {task.notes && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {task.notes}
                    </div>
                  )}
                </div>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', flexShrink: 0 }}>
                  {format(new Date(task.startIso), 'MMM d · HH:mm')}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
