import { format } from 'date-fns';
import { Command, FolderKanban, Mic, Plus, Settings, Sparkles, TrendingUp, Undo2, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TaskItem } from '../types';

export interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  icon: typeof Command;
  onRun: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  tasks: TaskItem[];
  canUndo: boolean;
  onUndo: () => void;
  onSelectTask: (task: TaskItem) => void;
  onNavigateView: (view: 'month' | 'week' | 'day') => void;
  onJumpToday: () => void;
  onOpenVoice: () => void;
  onOpenScan: () => void;
  onOpenPulse: () => void;
  onOpenZen: () => void;
  onOpenSettings: () => void;
  onQuickCreate: () => void;
  onClose: () => void;
}

export function CommandPaletteModal({
  open,
  tasks,
  canUndo,
  onUndo,
  onSelectTask,
  onNavigateView,
  onJumpToday,
  onOpenVoice,
  onOpenScan,
  onOpenPulse,
  onOpenZen,
  onOpenSettings,
  onQuickCreate,
  onClose,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const actions: PaletteAction[] = [
    ...(canUndo
      ? [{ id: 'undo', label: 'Undo Last Change', hint: 'Ctrl+Z', icon: Undo2, onRun: onUndo }]
      : []),
    { id: 'voice', label: 'Speak to Cadence AI', hint: 'Voice', icon: Mic, onRun: onOpenVoice },
    { id: 'scan', label: 'Scan Timetable / Screenshot', hint: 'Vision AI', icon: Upload, onRun: onOpenScan },
    { id: 'new', label: 'Create New Event', hint: 'New', icon: Plus, onRun: onQuickCreate },
    { id: 'pulse', label: 'Open Weekly Pulse & Energy', hint: 'Stats', icon: TrendingUp, onRun: onOpenPulse },
    { id: 'zen', label: 'Launch Focus Zen Timer', hint: 'Pomodoro', icon: Sparkles, onRun: onOpenZen },
    { id: 'today', label: 'Jump to Today', hint: 'Now', icon: FolderKanban, onRun: onJumpToday },
    { id: 'view-month', label: 'Switch Calendar to Month View', hint: 'View', icon: Command, onRun: () => onNavigateView('month') },
    { id: 'view-week', label: 'Switch Calendar to Week View', hint: 'View', icon: Command, onRun: () => onNavigateView('week') },
    { id: 'view-day', label: 'Switch Calendar to Day View', hint: 'View', icon: Command, onRun: () => onNavigateView('day') },
    { id: 'settings', label: 'Open Settings', hint: 'Prefs', icon: Settings, onRun: onOpenSettings },
  ];

  const q = query.trim().toLowerCase();
  const matchedActions = actions.filter(
    (a) => !q || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
  );
  const matchedTasks = tasks
    .filter((t) => !t.completed && (!q || t.title.toLowerCase().includes(q) || (t.location || '').toLowerCase().includes(q)))
    .slice(0, 6);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Command Palette">
      <div className="modal-card palette-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520, padding: 14 }}>
        <div className="palette-input-row">
          <Command size={15} color="var(--accent)" />
          <input
            type="text"
            autoFocus
            className="palette-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search events…"
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && matchedActions.length > 0) {
                matchedActions[0].onRun();
                onClose();
              }
            }}
          />
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="palette-results">
          {matchedActions.length > 0 && (
            <div className="palette-section">
              <div className="palette-label">Actions</div>
              {matchedActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    className="palette-row"
                    onClick={() => {
                      act.onRun();
                      onClose();
                    }}
                  >
                    <Icon size={14} color="var(--accent)" />
                    <span style={{ flex: 1, textAlign: 'left' }}>{act.label}</span>
                    <span className="palette-hint mono">{act.hint}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedTasks.length > 0 && (
            <div className="palette-section">
              <div className="palette-label">Active Tasks</div>
              {matchedTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="palette-row"
                  onClick={() => {
                    onSelectTask(t);
                    onClose();
                  }}
                >
                  <span>{t.emoji || '📌'}</span>
                  <span style={{ flex: 1, textAlign: 'left' }}>{t.title}</span>
                  <span className="palette-hint mono">
                    {t.isBacklog ? 'Flex' : format(new Date(t.startIso), 'MMM d HH:mm')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
