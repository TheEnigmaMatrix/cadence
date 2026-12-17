import { format, startOfDay } from 'date-fns';
import { ArrowRight, Minimize2, RotateCcw, Trash2 } from 'lucide-react';
import { TaskItem } from '../types';

interface OverdueRolloverProps {
  tasks: TaskItem[];
  now: Date;
  enabled: boolean;
  onMoveToToday: (task: TaskItem) => void;
  onShrinkTo15m: (task: TaskItem) => void;
  onDropTask: (task: TaskItem) => void;
  onMoveAllToday: (overdue: TaskItem[]) => void;
}

export function OverdueRollover({
  tasks,
  now,
  enabled,
  onMoveToToday,
  onShrinkTo15m,
  onDropTask,
  onMoveAllToday,
}: OverdueRolloverProps) {
  if (!enabled) return null;

  const todayStartMs = startOfDay(now).getTime();
  const overdue = tasks
    .filter((t) => !t.completed && !t.recurrenceRule && new Date(t.startIso).getTime() < todayStartMs)
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

  if (overdue.length === 0) return null;

  return (
    <div className="rollover-card" role="region" aria-label="Unfinished from earlier">
      <div className="rollover-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
          <RotateCcw size={13} color="var(--warning)" />
          <span>
            {overdue.length} unfinished item{overdue.length === 1 ? '' : 's'} from earlier
          </span>
        </div>
        {overdue.length > 1 && (
          <button
            type="button"
            className="icon-btn"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => onMoveAllToday(overdue)}
          >
            Move all to Today
          </button>
        )}
      </div>

      <div className="rollover-list">
        {overdue.map((task) => (
          <div key={task.id} className="rollover-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {task.title}
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Was {format(new Date(task.startIso), 'EEE, MMM d · HH:mm')}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                className="icon-btn"
                style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                onClick={() => onMoveToToday(task)}
                title="Move to an open slot today"
              >
                <ArrowRight size={12} />
                <span>Today</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                onClick={() => onShrinkTo15m(task)}
                title="Shrink to a quick 15-min version today"
              >
                <Minimize2 size={12} />
                <span>15m</span>
              </button>
              <button
                type="button"
                className="mini-icon-btn danger"
                onClick={() => onDropTask(task)}
                title="Drop task"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
