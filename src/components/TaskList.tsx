import { format, isSameDay, startOfDay } from 'date-fns';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Car,
  Check,
  Flame,
  GripVertical,
  Layers,
  ListChecks,
  Lock,
  MapPin,
  Minus,
  Paperclip,
  Pencil,
  Plus,
  Repeat,
  Share2,
  ShieldAlert,
  Snowflake,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { TaskItem } from '../types';
import { computeHabitStreak, getHabitHistoryDots, occursOnDate, projectTaskToDate, toDateKey } from '../utils/recurrence';
import { findOverlappingTaskIds } from '../utils/scheduling';

export type TaskFilterTab = 'day' | 'upcoming' | 'backlog' | 'completed';

interface TaskListProps {
  tasks: TaskItem[];
  selectedDate: Date;
  activeTab: TaskFilterTab;
  showHabitStreaks: boolean;
  onChangeTab: (tab: TaskFilterTab) => void;
  onToggleComplete: (task: TaskItem) => void;
  onFreezeHabitDay?: (task: TaskItem) => void;
  onIncrementProgress: (taskId: string, delta: number) => void;
  onQuickAddBacklog: (title: string) => void;
  onToggleChecklistItem: (taskId: string, itemId: string) => void;
  onEditTask: (task: TaskItem) => void;
  onShareTask?: (task: TaskItem) => void;
  onToggleAlarm: (task: TaskItem) => void;
  onDeleteTask: (task: TaskItem) => void;
}

export function TaskList({
  tasks,
  selectedDate,
  activeTab,
  showHabitStreaks,
  onChangeTab,
  onToggleComplete,
  onFreezeHabitDay,
  onIncrementProgress,
  onQuickAddBacklog,
  onToggleChecklistItem,
  onEditTask,
  onShareTask,
  onToggleAlarm,
  onDeleteTask,
}: TaskListProps) {
  const [quickBacklogText, setQuickBacklogText] = useState('');
  const selectedDayStart = startOfDay(selectedDate).getTime();

  const handleQuickAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!quickBacklogText.trim()) return;
    onQuickAddBacklog(quickBacklogText.trim());
    setQuickBacklogText('');
  };

  const filtered = tasks
    .filter((t) => {
      if (activeTab === 'completed') return t.completed;
      if (t.completed) return false;
      if (activeTab === 'backlog') return Boolean(t.isBacklog);
      if (t.isBacklog) return false;
      if (activeTab === 'day') {
        return occursOnDate(t, selectedDate);
      }
      return new Date(t.startIso).getTime() >= selectedDayStart || occursOnDate(t, selectedDate);
    })
    .map((t) => (activeTab === 'day' ? projectTaskToDate(t, selectedDate) : t))
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

  const upcomingCount = tasks.filter((t) => !t.completed && !t.isBacklog).length;
  const backlogCount = tasks.filter((t) => !t.completed && Boolean(t.isBacklog)).length;
  const doneCount = tasks.filter((t) => t.completed).length;
  const overlappingIds = activeTab === 'day' ? findOverlappingTaskIds(tasks, selectedDate) : new Set<string>();

  return (
    <section aria-label="Tasks" data-tour="tasks-panel">
      <div className="segmented" role="tablist" data-tour="tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'day'}
          className={activeTab === 'day' ? 'active' : ''}
          onClick={() => onChangeTab('day')}
        >
          {isSameDay(selectedDate, new Date()) ? 'Today' : format(selectedDate, 'MMM d')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'upcoming'}
          className={activeTab === 'upcoming' ? 'active' : ''}
          onClick={() => onChangeTab('upcoming')}
        >
          Scheduled ({upcomingCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'backlog'}
          className={activeTab === 'backlog' ? 'active' : ''}
          onClick={() => onChangeTab('backlog')}
        >
          Flex Queue ({backlogCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'completed'}
          className={activeTab === 'completed' ? 'active' : ''}
          onClick={() => onChangeTab('completed')}
        >
          Done ({doneCount})
        </button>
      </div>

      {activeTab === 'backlog' && (
        <form onSubmit={handleQuickAdd} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            className="text-input"
            value={quickBacklogText}
            onChange={(e) => setQuickBacklogText(e.target.value)}
            placeholder='Quick add goal (e.g. "Solve 5 DSA questions" or "Read 20 pages")…'
            style={{ height: 36 }}
          />
          <button type="submit" className="icon-btn primary" disabled={!quickBacklogText.trim()} style={{ height: 36 }}>
            <Plus size={14} />
            <span>Add</span>
          </button>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>
            {activeTab === 'completed'
              ? 'No completed tasks yet'
              : activeTab === 'backlog'
                ? 'Your Flex Queue is clear'
                : activeTab === 'day'
                  ? `Nothing scheduled for ${format(selectedDate, 'EEEE, MMM d')}`
                  : 'Your upcoming schedule is clear'}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            {activeTab === 'backlog'
              ? 'Say something like “I want to do 5 DSA questions today” — it lands here without cluttering your calendar.'
              : 'Tap the mic below and speak freely, or click any slot on the calendar.'}
          </div>
        </div>
      ) : (
        <div className="task-list">
          {filtered.map((task) => {
            const start = new Date(task.startIso);
            const showDate = activeTab !== 'day';
            const checklistDone = task.checklist?.filter((c) => c.done).length ?? 0;
            const checklistTotal = task.checklist?.length ?? 0;
            const streak = showHabitStreaks && task.recurrenceRule ? computeHabitStreak(task, selectedDate) : 0;
            const chainDots = showHabitStreaks && task.recurrenceRule ? getHabitHistoryDots(task, selectedDate, 14) : [];
            const dayKey = toDateKey(selectedDate);
            const isFrozenToday = Boolean(task.dateOverrides?.[dayKey]?.frozen);
            const hasOverlap = overlappingIds.has(task.id);
            const hasTargetCount = typeof task.targetCount === 'number' && task.targetCount > 0;
            const doneCountVal = task.completedCount ?? 0;
            const pct = hasTargetCount ? Math.min(100, Math.round((doneCountVal / task.targetCount!) * 100)) : 0;
            const catColor =
              task.completed
                ? 'var(--text-muted)'
                : task.category === 'deadline'
                  ? 'var(--cat-deadline, var(--accent))'
                  : task.category === 'routine'
                    ? 'var(--cat-routine, var(--success))'
                    : task.category === 'focus'
                      ? 'var(--cat-focus, var(--text-primary))'
                      : 'var(--cat-personal, var(--warning))';

            return (
              <article
                key={task.id}
                className={`task-card ${task.completed ? 'completed' : ''}`}
                style={{ borderLeft: `3px solid ${catColor}` }}
                draggable={!task.completed}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/cadence-task-id', task.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
              >
                {!task.completed && (
                  <span className="task-drag-grip" title="Drag onto Week or Day calendar to time-block">
                    <GripVertical size={13} />
                  </span>
                )}
                <button
                  type="button"
                  className={`task-check ${task.completed ? 'checked' : ''}`}
                  onClick={() => onToggleComplete(task)}
                  aria-label={task.completed ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                >
                  {task.completed && <Check size={12} strokeWidth={2.8} />}
                </button>

                <div className="task-body">
                  <div className="task-title-row">
                    <span
                      className="task-title"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onEditTask(task)}
                      title="Click to open details, notes & checklist"
                    >
                      {task.emoji ? `${task.emoji} ` : ''}
                      {task.title}
                    </span>
                    <span className="task-time-pill">
                      {task.isBacklog
                        ? `Flex · ${format(start, 'MMM d')}`
                        : `${showDate ? `${format(start, 'MMM d')} · ` : ''}${
                            task.allDay ? 'All day' : format(start, 'HH:mm')
                          }`}
                    </span>
                  </div>

                  {hasTargetCount && !task.completed && (
                    <div className="qty-progress-row">
                      <div className="qty-bar-track">
                        <div className="qty-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>
                        {doneCountVal}/{task.targetCount}
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => onIncrementProgress(task.id, -1)}
                          disabled={doneCountVal <= 0}
                          title="Decrease count"
                        >
                          <Minus size={12} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                          onClick={() => onIncrementProgress(task.id, 1)}
                          title="Log +1 completed"
                        >
                          <Plus size={11} />
                          <span>1</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="task-meta-row">
                    {task.isBacklog && (
                      <span className="meta-chip">
                        <Layers size={11} />
                        Unscheduled · Drag to calendar anytime
                      </span>
                    )}

                    {task.recurrenceLabel && (
                      <span className="meta-chip">
                        <Repeat size={11} />
                        {task.recurrenceLabel}
                      </span>
                    )}

                    {streak > 0 && (
                      <span className="meta-chip streak-chip" title={`${streak}-day completion streak`}>
                        <Flame size={11} />
                        {streak}d
                      </span>
                    )}

                    {task.isFixed && (
                      <span className="meta-chip" title="Fixed commitment (not moved by AI)">
                        <Lock size={10} />
                        Fixed
                      </span>
                    )}

                    {task.hardAlarm && (
                      <span className="meta-chip deadline" title="Escalating Hard Alarm: 60m, 30m, 10m before">
                        <ShieldAlert size={11} />
                        Hard Alarm
                      </span>
                    )}

                    {hasOverlap && (
                      <span className="meta-chip overlap-chip" title="Overlaps with another event on this day">
                        <AlertTriangle size={11} />
                        Overlap
                      </span>
                    )}

                    {task.deadlineIso && (
                      <span className="meta-chip deadline">
                        <Calendar size={11} />
                        Due {format(new Date(task.deadlineIso), 'MMM d, yyyy')}
                      </span>
                    )}

                    {checklistTotal > 0 && (
                      <span className="meta-chip">
                        <ListChecks size={11} />
                        {checklistDone}/{checklistTotal} steps
                      </span>
                    )}

                    {task.location && (
                      <span className="meta-chip" title={`Location: ${task.location}`}>
                        <MapPin size={10} />
                        {task.location}
                      </span>
                    )}

                    {task.travelBufferMinutes && !task.completed && (
                      <span className="meta-chip" title="Protected commute buffer ahead of start time">
                        <Car size={11} />
                        +{task.travelBufferMinutes}m commute
                      </span>
                    )}

                    {task.attachments && task.attachments.length > 0 && (
                      <span className="meta-chip" title="Attached files or links">
                        <Paperclip size={10} />
                        {task.attachments.length} file{task.attachments.length === 1 ? '' : 's'}
                      </span>
                    )}

                    {task.notes && (
                      <span className="meta-chip" title={task.notes}>
                        <StickyNote size={11} />
                        Notes
                      </span>
                    )}

                    {task.alarmEnabled && !task.completed && !task.isBacklog && (
                      <span className="meta-chip">
                        <Bell size={11} />
                        {task.reminderMinutes >= 60
                          ? `${Math.round(task.reminderMinutes / 60)}h prior`
                          : `${task.reminderMinutes}m prior`}
                      </span>
                    )}
                  </div>

                  {chainDots.length > 0 && !task.completed && (
                    <div className="habit-chain-row" title="14-day habit chain">
                      {chainDots.map((dot) => (
                        <span
                          key={dot.dateKey}
                          className={`habit-chain-dot ${dot.state}`}
                          title={`${dot.label}: ${dot.state}`}
                        />
                      ))}
                      {onFreezeHabitDay && activeTab === 'day' && (
                        <button
                          type="button"
                          className={`habit-freeze-btn ${isFrozenToday ? 'active' : ''}`}
                          onClick={() => onFreezeHabitDay(task)}
                          title={isFrozenToday ? 'Unfreeze today' : 'Sick / Rest day freeze (keeps your streak)'}
                        >
                          <Snowflake size={10} />
                          <span>{isFrozenToday ? 'Frozen' : 'Freeze'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {task.checklist && task.checklist.length > 0 && !task.completed && (
                    <div className="inline-checklist">
                      {task.checklist.map((step) => (
                        <label key={step.id} className="inline-check-item">
                          <input
                            type="checkbox"
                            checked={step.done}
                            onChange={() => onToggleChecklistItem(task.id, step.id)}
                            style={{ accentColor: 'var(--accent)' }}
                          />
                          <span className={step.done ? 'checklist-done-text' : ''}>{step.text}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {task.notes && !task.completed && <div className="task-note-preview">{task.notes}</div>}

                  {task.reasoning && (
                    <div className="task-meta-row" style={{ marginTop: 4 }}>
                      <span className="meta-chip reasoning">
                        <Sparkles size={11} />
                        {task.reasoning}
                      </span>
                    </div>
                  )}
                </div>

                <div className="task-actions">
                  {onShareTask && !task.completed && (
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => onShareTask(task)}
                      title="Share WhatsApp invite card or .ics"
                    >
                      <Share2 size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="mini-icon-btn"
                    onClick={() => onEditTask(task)}
                    title="Edit notes, checklist & time"
                  >
                    <Pencil size={13} />
                  </button>
                  {!task.completed && !task.isBacklog && (
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => onToggleAlarm(task)}
                      title={task.alarmEnabled ? 'Mute alarm for this task' : 'Enable alarm for this task'}
                      style={{ color: task.alarmEnabled ? 'var(--accent)' : undefined }}
                    >
                      <Bell size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="mini-icon-btn danger"
                    onClick={() => onDeleteTask(task)}
                    title="Delete task"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
