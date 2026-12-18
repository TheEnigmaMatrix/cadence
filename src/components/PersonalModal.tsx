import { addMonths, addYears, differenceInCalendarDays, format, startOfDay } from 'date-fns';
import { Cake, Heart, Plus, Receipt, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { PersonalKind, TaskItem } from '../types';

interface PersonalModalProps {
  open: boolean;
  tasks: TaskItem[];
  now: Date;
  onAddPersonal: (item: {
    title: string;
    dateStr: string;
    kind: PersonalKind;
    alsoAddPrep: boolean;
  }) => void;
  onDelete: (task: TaskItem) => void;
  onJumpToDate: (date: Date) => void;
  onClose: () => void;
}

export function getNextOccurrenceDate(task: TaskItem, now: Date): Date {
  const today = startOfDay(now);
  const base = startOfDay(new Date(task.startIso));
  const rule = (task.recurrenceRule || '').toUpperCase();

  if (
    rule.includes('FREQ=YEARLY') ||
    task.personalKind === 'birthday' ||
    task.personalKind === 'anniversary' ||
    task.personalKind === 'renewal' ||
    task.personalKind === 'occasion'
  ) {
    let candidate = new Date(today.getFullYear(), base.getMonth(), base.getDate(), 9, 0, 0);
    if (candidate.getTime() < today.getTime()) {
      candidate = addYears(candidate, 1);
    }
    return candidate;
  }

  if (rule.includes('FREQ=MONTHLY') || task.personalKind === 'bill') {
    let candidate = new Date(today.getFullYear(), today.getMonth(), base.getDate(), 9, 0, 0);
    if (candidate.getTime() < today.getTime()) {
      candidate = addMonths(candidate, 1);
    }
    return candidate;
  }

  return base;
}

export function isPersonalTask(task: TaskItem): boolean {
  return Boolean(task.personalKind);
}

function getPersonalIcon(kind?: PersonalKind) {
  if (kind === 'anniversary') return <Heart size={15} color="var(--accent)" />;
  if (kind === 'bill') return <Receipt size={15} color="var(--warning)" />;
  if (kind === 'renewal') return <RefreshCw size={15} color="var(--success)" />;
  if (kind === 'occasion') return <Sparkles size={15} color="var(--accent)" />;
  return <Cake size={15} color="var(--accent)" />;
}

const KIND_LABELS: Record<PersonalKind, string> = {
  birthday: 'Birthday',
  anniversary: 'Anniversary',
  occasion: 'Special Occasion',
  bill: 'Monthly Bill',
  renewal: 'Yearly Renewal',
};

export function PersonalModal({
  open,
  tasks,
  now,
  onAddPersonal,
  onDelete,
  onJumpToDate,
  onClose,
}: PersonalModalProps) {
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(() => format(now, 'yyyy-MM-dd'));
  const [kind, setKind] = useState<PersonalKind>('birthday');
  const [alsoAddPrep, setAlsoAddPrep] = useState(true);
  const [filterKind, setFilterKind] = useState<'all' | 'celebrations' | 'bills'>('all');

  if (!open) return null;

  const items = tasks
    .filter(isPersonalTask)
    .filter((t) => {
      if (filterKind === 'celebrations') {
        return t.personalKind === 'birthday' || t.personalKind === 'anniversary' || t.personalKind === 'occasion';
      }
      if (filterKind === 'bills') {
        return t.personalKind === 'bill' || t.personalKind === 'renewal';
      }
      return true;
    })
    .map((task) => {
      const nextDate = getNextOccurrenceDate(task, now);
      const daysAway = differenceInCalendarDays(nextDate, startOfDay(now));
      return { task, nextDate, daysAway };
    })
    .sort((a, b) => a.daysAway - b.daysAway);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateStr) return;
    onAddPersonal({
      title: title.trim(),
      dateStr,
      kind,
      alsoAddPrep: (kind === 'birthday' || kind === 'anniversary' || kind === 'occasion') && alsoAddPrep,
    });
    setTitle('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div className="brief-kicker">
              <Heart size={13} />
              <span>Personal</span>
            </div>
            <h2 className="modal-title" style={{ marginTop: 3 }}>
              Personal Occasions &amp; Milestones
            </h2>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close Personal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="setting-block-card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 145px 132px', gap: 8 }}>
            <input
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'birthday'
                  ? "e.g. Mama's Birthday"
                  : kind === 'anniversary'
                    ? 'e.g. Parents Anniversary'
                    : kind === 'occasion'
                      ? 'e.g. Housewarming / Festival'
                      : kind === 'bill'
                        ? 'e.g. House Rent'
                        : 'e.g. Passport Renewal'
              }
              required
            />
            <select
              className="select-input"
              value={kind}
              onChange={(e) => setKind(e.target.value as PersonalKind)}
            >
              <option value="birthday">Birthday</option>
              <option value="anniversary">Anniversary</option>
              <option value="occasion">Other Occasion</option>
              <option value="bill">Monthly Bill</option>
              <option value="renewal">Yearly Renewal</option>
            </select>
            <input
              type="date"
              className="text-input mono"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            {kind === 'birthday' || kind === 'anniversary' || kind === 'occasion' ? (
              <label className="inline-check-item" style={{ fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={alsoAddPrep}
                  onChange={(e) => setAlsoAddPrep(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span>Remind 4 days prior for gift / prep</span>
              </label>
            ) : (
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {kind === 'bill' ? 'Repeats monthly' : 'Repeats yearly'}
              </span>
            )}
            <button type="submit" className="icon-btn primary">
              <Plus size={13} />
              <span>Save</span>
            </button>
          </div>
        </form>

        <div className="segmented" style={{ marginBottom: 10 }}>
          <button
            type="button"
            className={filterKind === 'all' ? 'active' : ''}
            onClick={() => setFilterKind('all')}
          >
            All ({tasks.filter(isPersonalTask).length})
          </button>
          <button
            type="button"
            className={filterKind === 'celebrations' ? 'active' : ''}
            onClick={() => setFilterKind('celebrations')}
          >
            Birthdays &amp; Occasions
          </button>
          <button
            type="button"
            className={filterKind === 'bills' ? 'active' : ''}
            onClick={() => setFilterKind('bills')}
          >
            Bills &amp; Renewals
          </button>
        </div>

        <div className="search-results" style={{ maxHeight: 270 }}>
          {items.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
              Nothing saved in Personal yet. Add one above or tell the AI &ldquo;Tomorrow is Mama&apos;s birthday&rdquo;.
            </div>
          ) : (
            items.map(({ task, nextDate, daysAway }) => {
              const badge =
                daysAway === 0
                  ? 'Today!'
                  : daysAway === 1
                    ? 'Tomorrow'
                    : daysAway <= 5
                      ? `In ${daysAway}d · Soon`
                      : `In ${daysAway}d`;

              return (
                <div key={task.id} className="search-result-row" style={{ cursor: 'default' }}>
                  {getPersonalIcon(task.personalKind)}

                  <button
                    type="button"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      textAlign: 'left',
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      onJumpToDate(nextDate);
                      onClose();
                    }}
                  >
                    <div className="search-result-title">{task.title}</div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {KIND_LABELS[task.personalKind || 'occasion']} · {format(nextDate, 'EEE, MMM d, yyyy')}
                    </div>
                  </button>

                  <span className={`meta-chip ${daysAway <= 5 ? 'deadline' : ''}`}>{badge}</span>

                  <button
                    type="button"
                    className="mini-icon-btn danger"
                    onClick={() => onDelete(task)}
                    title="Remove from Personal"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
