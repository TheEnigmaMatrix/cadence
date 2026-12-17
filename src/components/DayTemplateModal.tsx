import { format } from 'date-fns';
import { BookmarkPlus, LayoutTemplate, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { DayTemplate } from '../types';

interface DayTemplateModalProps {
  open: boolean;
  selectedDate: Date;
  templates: DayTemplate[];
  hasDayTasksToSave: boolean;
  onApplyTemplate: (template: DayTemplate) => void;
  onSaveCurrentDayAsTemplate: (name: string) => void;
  onDeleteCustomTemplate: (id: string) => void;
  onClose: () => void;
}

export function DayTemplateModal({
  open,
  selectedDate,
  templates,
  hasDayTasksToSave,
  onApplyTemplate,
  onSaveCurrentDayAsTemplate,
  onDeleteCustomTemplate,
  onClose,
}: DayTemplateModalProps) {
  const [newName, setNewName] = useState('');

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div className="brief-kicker">
              <LayoutTemplate size={13} />
              <span>Day Templates · {format(selectedDate, 'EEE, MMM d')}</span>
            </div>
            <h2 className="modal-title" style={{ marginTop: 3 }}>
              Apply a Day Blueprint
            </h2>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close templates">
            <X size={18} />
          </button>
        </div>

        <div className="settings-stack" style={{ maxHeight: 310, overflowY: 'auto' }}>
          {templates.map((tpl) => {
            const isCustom = tpl.id.startsWith('custom-');
            return (
              <div key={tpl.id} className="setting-row-card" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="toggle-title">{tpl.name}</div>
                  <div className="toggle-desc" style={{ marginBottom: 6 }}>
                    {tpl.description}
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {tpl.items.map((item, idx) => (
                      <span key={idx} className="meta-chip mono" style={{ fontSize: 10.5 }}>
                        {String(item.startHour).padStart(2, '0')}:{String(item.startMinute).padStart(2, '0')} ·{' '}
                        {item.title}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  {isCustom && (
                    <button
                      type="button"
                      className="mini-icon-btn danger"
                      onClick={() => onDeleteCustomTemplate(tpl.id)}
                      title="Delete custom template"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn primary"
                    onClick={() => {
                      onApplyTemplate(tpl);
                      onClose();
                    }}
                  >
                    Apply
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {hasDayTasksToSave && (
          <div className="setting-block-card" style={{ marginTop: 14 }}>
            <div className="toggle-title" style={{ marginBottom: 6 }}>
              Save {format(selectedDate, 'MMM d')} as Reusable Template
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="text-input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Template name (e.g. My Monday Routine)"
              />
              <button
                type="button"
                className="icon-btn"
                disabled={!newName.trim()}
                onClick={() => {
                  onSaveCurrentDayAsTemplate(newName.trim());
                  setNewName('');
                }}
              >
                <BookmarkPlus size={14} />
                <span>Save</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
