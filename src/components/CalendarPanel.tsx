import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  setHours,
  setMinutes,
  setMonth,
  setSeconds,
  setYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, LayoutTemplate, Plus, Share2 } from 'lucide-react';
import { memo, PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import { CalendarViewMode, TaskCategory, TaskItem } from '../types';
import { occursOnDate, projectTaskToDate } from '../utils/recurrence';

interface CalendarPanelProps {
  tasks: TaskItem[];
  selectedDate: Date;
  now: Date;
  viewMode: CalendarViewMode;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  onSelectDate: (date: Date) => void;
  onSelectTask: (task: TaskItem) => void;
  onQuickCreateOnDate: (date: Date, hour?: number) => void;
  onRescheduleTask: (taskId: string, newStartIso: string, newEndIso: string) => void;
  onDropTaskToSlot: (taskId: string, targetDate: Date, targetHour: number) => void;
  onOpenFreeSlots: () => void;
  onOpenTemplates: () => void;
}

const START_HOUR = 6;
const END_HOUR = 23;
const DAY_ROW_HEIGHT = 44;
const WEEK_START_HOUR = 6;
const WEEK_END_HOUR = 21;
const WEEK_ROW_HEIGHT = 38;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface DragPreview {
  taskId: string;
  mode: 'move' | 'resize';
  startIso: string;
  endIso: string;
}

function getCategoryAccent(category: TaskCategory, completed: boolean): string {
  if (completed) return 'var(--text-muted)';
  if (category === 'deadline') return 'var(--cat-deadline, var(--accent))';
  if (category === 'routine') return 'var(--cat-routine, var(--success))';
  if (category === 'focus') return 'var(--cat-focus, var(--text-primary))';
  return 'var(--cat-personal, var(--warning))';
}

function snapQuarterHours(deltaMinutes: number): number {
  return Math.round(deltaMinutes / 15) * 15;
}

export const CalendarPanel = memo(function CalendarPanel({
  tasks,
  selectedDate,
  now,
  viewMode,
  onChangeViewMode,
  onSelectDate,
  onSelectTask,
  onQuickCreateOnDate,
  onRescheduleTask,
  onDropTaskToSlot,
  onOpenFreeSlots,
  onOpenTemplates,
}: CalendarPanelProps) {
  const [openPicker, setOpenPicker] = useState<'month' | 'year' | null>(null);
  const [yearPageStart, setYearPageStart] = useState<number>(() => selectedDate.getFullYear() - 4);
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all');
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openPicker) return;
    const onDocClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenPicker(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPicker(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openPicker]);

  const handlePrev = () => {
    if (viewMode === 'month') onSelectDate(subMonths(selectedDate, 1));
    else if (viewMode === 'week') onSelectDate(subWeeks(selectedDate, 1));
    else onSelectDate(addDays(selectedDate, -1));
  };

  const handleNext = () => {
    if (viewMode === 'month') onSelectDate(addMonths(selectedDate, 1));
    else if (viewMode === 'week') onSelectDate(addWeeks(selectedDate, 1));
    else onSelectDate(addDays(selectedDate, 1));
  };

  const activeYear = selectedDate.getFullYear();
  const activeMonth = selectedDate.getMonth();
  const yearRange = Array.from({ length: 12 }, (_, idx) => yearPageStart + idx);
  const visibleTasks = categoryFilter === 'all' ? tasks : tasks.filter((t) => t.category === categoryFilter);

  return (
    <aside className="calendar-card" aria-label="Built-in Calendar" data-tour="calendar">
      <div className="calendar-toolbar">
        <div className="calendar-nav-group" ref={pickerRef} style={{ position: 'relative' }}>
          <div className="calendar-title-triggers">
            <button
              type="button"
              className={`calendar-title-btn ${openPicker === 'month' ? 'active' : ''}`}
              onClick={() => setOpenPicker((p) => (p === 'month' ? null : 'month'))}
              title="Jump to any month"
            >
              <span>{format(selectedDate, 'MMMM')}</span>
              <ChevronDown size={14} />
            </button>
            <button
              type="button"
              className={`calendar-title-btn ${openPicker === 'year' ? 'active' : ''}`}
              onClick={() => {
                setYearPageStart(activeYear - 4);
                setOpenPicker((p) => (p === 'year' ? null : 'year'));
              }}
              title="Jump to any year"
            >
              <span>{format(selectedDate, 'yyyy')}</span>
              <ChevronDown size={14} />
            </button>
          </div>

          {viewMode === 'week' && (
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {format(startOfWeek(selectedDate, { weekStartsOn: 1 }), 'MMM d')}–
              {format(endOfWeek(selectedDate, { weekStartsOn: 1 }), 'MMM d')}
            </span>
          )}

          {openPicker === 'month' && (
            <div className="cal-picker-popover" role="dialog" aria-label="Select month">
              <div className="cal-picker-head">
                <span className="cal-picker-label">Select Month · {activeYear}</span>
                <button
                  type="button"
                  className="mini-icon-btn"
                  onClick={() => setOpenPicker('year')}
                  title="Switch to year picker"
                  style={{ width: 'auto', padding: '0 6px', fontSize: 11 }}
                >
                  Change Year
                </button>
              </div>
              <div className="cal-picker-grid">
                {MONTHS_SHORT.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    className={`cal-picker-item ${idx === activeMonth ? 'selected' : ''}`}
                    onClick={() => {
                      onSelectDate(setMonth(selectedDate, idx));
                      setOpenPicker(null);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {openPicker === 'year' && (
            <div className="cal-picker-popover" role="dialog" aria-label="Select year">
              <div className="cal-picker-head">
                <button
                  type="button"
                  className="mini-icon-btn"
                  onClick={() => setYearPageStart((y) => y - 12)}
                  aria-label="Previous years"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="cal-picker-label mono">
                  {yearRange[0]} – {yearRange[yearRange.length - 1]}
                </span>
                <button
                  type="button"
                  className="mini-icon-btn"
                  onClick={() => setYearPageStart((y) => y + 12)}
                  aria-label="Next years"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              <div className="cal-picker-grid">
                {yearRange.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    className={`cal-picker-item mono ${yr === activeYear ? 'selected' : ''} ${
                      yr === now.getFullYear() ? 'current-yr' : ''
                    }`}
                    onClick={() => {
                      onSelectDate(setYear(selectedDate, yr));
                      setOpenPicker('month');
                    }}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="date-nav">
            <button type="button" className="icon-btn" onClick={handlePrev} aria-label="Previous">
              <ChevronLeft size={14} />
            </button>
            <button type="button" className="icon-btn" onClick={() => onSelectDate(new Date())}>
              Today
            </button>
            <button type="button" className="icon-btn" onClick={handleNext} aria-label="Next">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="calendar-right-controls">
          <div className="segmented" style={{ marginBottom: 0 }}>
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={viewMode === mode ? 'active' : ''}
                onClick={() => onChangeViewMode(mode)}
              >
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-tour="templates"
            className="icon-btn"
            onClick={onOpenTemplates}
            title="Apply a Day Template"
          >
            <LayoutTemplate size={14} />
          </button>

          <button
            type="button"
            data-tour="free-slots"
            className="icon-btn"
            onClick={onOpenFreeSlots}
            title="Copy your open free time slots"
          >
            <Share2 size={14} />
            <span className="hide-xs">Free Slots</span>
          </button>

          <button
            type="button"
            className="icon-btn primary"
            onClick={() => onQuickCreateOnDate(selectedDate)}
            title="Add event on selected day"
          >
            <Plus size={14} />
            <span className="hide-xs">New</span>
          </button>
        </div>
      </div>

      {viewMode === 'month' && (
        <>
          <MonthGrid
            tasks={visibleTasks}
            selectedDate={selectedDate}
            now={now}
            onSelectDate={onSelectDate}
            onSelectTask={onSelectTask}
            onQuickCreateOnDate={onQuickCreateOnDate}
            onRescheduleTask={onRescheduleTask}
            onDropTaskToSlot={onDropTaskToSlot}
          />
          <MonthSelectedAgenda
            tasks={visibleTasks}
            selectedDate={selectedDate}
            onSelectTask={onSelectTask}
            onQuickCreate={() => onQuickCreateOnDate(selectedDate)}
          />
        </>
      )}

      {viewMode === 'week' && (
        <WeekGrid
          tasks={visibleTasks}
          selectedDate={selectedDate}
          now={now}
          onSelectDate={onSelectDate}
          onSelectTask={onSelectTask}
          onQuickCreateOnDate={onQuickCreateOnDate}
          onRescheduleTask={onRescheduleTask}
          onDropTaskToSlot={onDropTaskToSlot}
        />
      )}

      {viewMode === 'day' && (
        <DayGrid
          tasks={visibleTasks}
          selectedDate={selectedDate}
          now={now}
          onSelectTask={onSelectTask}
          onQuickCreateOnDate={onQuickCreateOnDate}
          onRescheduleTask={onRescheduleTask}
          onDropTaskToSlot={onDropTaskToSlot}
        />
      )}

      <div className="calendar-legend-bar" data-tour="legend" aria-label="Filter calendar by task category">
        {(
          [
            { id: 'all', label: 'All', color: 'var(--text-secondary)' },
            { id: 'deadline', label: 'Urgent / Deadlines', color: 'var(--cat-deadline, var(--accent))' },
            { id: 'focus', label: 'Focus', color: 'var(--cat-focus, var(--text-primary))' },
            { id: 'routine', label: 'Routines', color: 'var(--cat-routine, var(--success))' },
            { id: 'personal', label: 'Personal', color: 'var(--cat-personal, var(--warning))' },
          ] as const
        ).map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`legend-pill ${categoryFilter === cat.id ? 'active' : ''}`}
            onClick={() => setCategoryFilter(cat.id)}
          >
            {cat.id !== 'all' && <span className="legend-dot" style={{ background: cat.color }} />}
            <span>{cat.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
});

function MonthSelectedAgenda({
  tasks,
  selectedDate,
  onSelectTask,
  onQuickCreate,
}: {
  tasks: TaskItem[];
  selectedDate: Date;
  onSelectTask: (t: TaskItem) => void;
  onQuickCreate: () => void;
}) {
  const dayTasks = tasks
    .filter((t) => occursOnDate(t, selectedDate))
    .map((t) => projectTaskToDate(t, selectedDate))
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

  return (
    <div className="month-agenda-strip">
      <div className="month-agenda-head">
        <span style={{ fontSize: 12, fontWeight: 600 }}>
          {format(selectedDate, 'EEEE, MMM d')} · {dayTasks.length} event{dayTasks.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          className="icon-btn"
          style={{ height: 24, fontSize: 11, padding: '0 8px' }}
          onClick={onQuickCreate}
        >
          <Plus size={11} />
          <span>Add</span>
        </button>
      </div>
      {dayTasks.length > 0 && (
        <div className="month-agenda-chips">
          {dayTasks.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`month-agenda-chip ${t.completed ? 'completed' : ''}`}
              style={{ borderLeftColor: getCategoryAccent(t.category, t.completed) }}
              onClick={() => onSelectTask(t)}
            >
              <span className="mono">{format(new Date(t.startIso), 'HH:mm')}</span>
              <span>{t.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MonthGrid({
  tasks,
  selectedDate,
  now,
  onSelectDate,
  onSelectTask,
  onQuickCreateOnDate,
  onRescheduleTask,
  onDropTaskToSlot,
}: {
  tasks: TaskItem[];
  selectedDate: Date;
  now: Date;
  onSelectDate: (d: Date) => void;
  onSelectTask: (t: TaskItem) => void;
  onQuickCreateOnDate: (d: Date, hour?: number) => void;
  onRescheduleTask: (taskId: string, newStartIso: string, newEndIso: string) => void;
  onDropTaskToSlot: (taskId: string, targetDate: Date, targetHour: number) => void;
}) {
  const [dragOverIso, setDragOverIso] = useState<string | null>(null);
  const monthStart = startOfMonth(selectedDate);
  const monthEnd = endOfMonth(selectedDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const days: Date[] = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }

  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="month-grid-wrap">
      <div className="month-weekdays">
        {weekdays.map((wd) => (
          <div key={wd} className="month-weekday">
            {wd}
          </div>
        ))}
      </div>

      <div className="month-cells">
        {days.map((day) => {
          const inMonth = isSameMonth(day, selectedDate);
          const isToday = isSameDay(day, now);
          const isSelected = isSameDay(day, selectedDate);

          const dayTasks = tasks
            .filter((t) => occursOnDate(t, day))
            .map((t) => projectTaskToDate(t, day))
            .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

          const visibleTasks = dayTasks.slice(0, 3);
          const overflowCount = dayTasks.length - visibleTasks.length;
          const hasPersonalDay = dayTasks.some((t) => Boolean(t.personalKind));

          const dayKey = day.toISOString();
          return (
            <div
              key={dayKey}
              className={`month-cell ${inMonth ? '' : 'outside'} ${isSelected ? 'selected' : ''} ${
                isToday ? 'today' : ''
              } ${dragOverIso === dayKey ? 'drag-over' : ''}`}
              onClick={() => onSelectDate(day)}
              onDoubleClick={() => onQuickCreateOnDate(day)}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('text/cadence-task-id')) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverIso !== dayKey) setDragOverIso(dayKey);
                }
              }}
              onDragLeave={() => {
                if (dragOverIso === dayKey) setDragOverIso(null);
              }}
              onDrop={(e) => {
                setDragOverIso(null);
                const taskId = e.dataTransfer.getData('text/cadence-task-id');
                if (!taskId) return;
                e.preventDefault();
                const timeRaw = e.dataTransfer.getData('text/cadence-task-time');
                if (timeRaw) {
                  try {
                    const parsed = JSON.parse(timeRaw) as {
                      hour: number;
                      minute: number;
                      durMs: number;
                    };
                    const newStart = setSeconds(
                      setMinutes(setHours(day, parsed.hour), parsed.minute),
                      0
                    );
                    const newEnd = new Date(newStart.getTime() + Math.max(15 * 60_000, parsed.durMs));
                    onRescheduleTask(taskId, newStart.toISOString(), newEnd.toISOString());
                    onSelectDate(day);
                    return;
                  } catch {
                    // Fall through to default drop slot
                  }
                }
                onDropTaskToSlot(taskId, day, 9);
              }}
            >
              <div className="month-cell-head">
                <span className={`month-day-num ${isToday ? 'today-badge' : ''}`}>{format(day, 'd')}</span>
                {hasPersonalDay && (
                  <span style={{ fontSize: 10, color: 'var(--accent)' }} title="Personal occasion">
                    ♥
                  </span>
                )}
                <button
                  type="button"
                  className="cell-add-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickCreateOnDate(day);
                  }}
                  title={`Add event on ${format(day, 'MMM d')}`}
                  aria-label={`Add event on ${format(day, 'MMM d')}`}
                >
                  <Plus size={11} />
                </button>
              </div>

              <div className="month-events">
                {visibleTasks.map((task) => {
                  const accent = getCategoryAccent(task.category, task.completed);
                  const startDate = new Date(task.startIso);
                  const endDate = new Date(task.endIso);
                  const labelTitle = task.emoji ? `${task.emoji} ${task.title}` : task.title;
                  return (
                    <button
                      key={`${task.id}-${day.toISOString()}`}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/cadence-task-id', task.id);
                        e.dataTransfer.setData(
                          'text/cadence-task-time',
                          JSON.stringify({
                            hour: startDate.getHours(),
                            minute: startDate.getMinutes(),
                            durMs: Math.max(15 * 60_000, endDate.getTime() - startDate.getTime()),
                          })
                        );
                      }}
                      className={`month-event-pill ${task.completed ? 'completed' : ''}`}
                      style={{ borderLeftColor: accent }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTask(task);
                      }}
                      title={`Drag to another day or click to inspect · ${format(startDate, 'HH:mm')} · ${labelTitle}`}
                    >
                      <span className="mono pill-time">{format(startDate, 'HH:mm')}</span>
                      <span className="pill-text">{labelTitle}</span>
                    </button>
                  );
                })}
                {overflowCount > 0 && <div className="month-overflow">+{overflowCount} more</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeekGrid({
  tasks,
  selectedDate,
  now,
  onSelectDate,
  onSelectTask,
  onQuickCreateOnDate,
  onRescheduleTask,
  onDropTaskToSlot,
}: {
  tasks: TaskItem[];
  selectedDate: Date;
  now: Date;
  onSelectDate: (d: Date) => void;
  onSelectTask: (t: TaskItem) => void;
  onQuickCreateOnDate: (d: Date, hour?: number) => void;
  onRescheduleTask: (taskId: string, newStartIso: string, newEndIso: string) => void;
  onDropTaskToSlot: (taskId: string, targetDate: Date, targetHour: number) => void;
}) {
  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const hours = Array.from({ length: WEEK_END_HOUR - WEEK_START_HOUR + 1 }, (_, i) => WEEK_START_HOUR + i);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);

  const startDrag = (
    e: ReactPointerEvent<HTMLElement>,
    task: TaskItem,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origStartMs = new Date(task.startIso).getTime();
    const origEndMs = new Date(task.endIso).getTime();
    const durationMs = Math.max(15 * 60_000, origEndMs - origStartMs);
    const colWidth = gridRef.current ? Math.max(40, (gridRef.current.clientWidth - 48) / 7) : 80;
    let moved = false;
    let latestStartIso = task.startIso;
    let latestEndIso = task.endIso;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (!moved) return;

      const deltaMins = snapQuarterHours((dy / WEEK_ROW_HEIGHT) * 60);
      if (mode === 'move') {
        const dayShift = Math.round(dx / colWidth);
        const dayMin = startOfDay(weekStart).getTime() + WEEK_START_HOUR * 60_000 * 60;
        void dayMin;
        const nextStartMs = origStartMs + dayShift * 86400_000 + deltaMins * 60_000;
        latestStartIso = new Date(nextStartMs).toISOString();
        latestEndIso = new Date(nextStartMs + durationMs).toISOString();
      } else {
        const nextEndMs = Math.max(origStartMs + 15 * 60_000, origEndMs + deltaMins * 60_000);
        latestStartIso = task.startIso;
        latestEndIso = new Date(nextEndMs).toISOString();
      }

      setDragPreview({
        taskId: task.id,
        mode,
        startIso: latestStartIso,
        endIso: latestEndIso,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragPreview(null);
      if (!moved) {
        onSelectTask(task);
      } else if (latestStartIso !== task.startIso || latestEndIso !== task.endIso) {
        onRescheduleTask(task.id, latestStartIso, latestEndIso);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="week-grid-wrap">
      <div className="week-header-row">
        <div className="week-time-gutter" />
        {weekDays.map((day) => {
          const isToday = isSameDay(day, now);
          const isSelected = isSameDay(day, selectedDate);
          return (
            <button
              key={day.toISOString()}
              type="button"
              className={`week-day-header ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
              onClick={() => onSelectDate(day)}
            >
              <span className="week-day-name">{format(day, 'EEE')}</span>
              <span className={`week-day-num ${isToday ? 'today-badge' : ''}`}>{format(day, 'd')}</span>
            </button>
          );
        })}
      </div>

      <div className="week-body-scroll">
        <div className="week-body-grid" ref={gridRef}>
          <div className="week-time-col">
            {hours.map((h) => (
              <div key={h} className="week-hour-label" style={{ height: WEEK_ROW_HEIGHT }}>
                {String(h).padStart(2, '0')}:00
              </div>
            ))}
          </div>

          {weekDays.map((day) => {
            const dayTasks = tasks
              .filter((t) => !t.allDay)
              .map((t) => {
                if (dragPreview && dragPreview.taskId === t.id) {
                  return isSameDay(new Date(dragPreview.startIso), day)
                    ? { ...t, startIso: dragPreview.startIso, endIso: dragPreview.endIso }
                    : null;
                }
                return occursOnDate(t, day) ? projectTaskToDate(t, day) : null;
              })
              .filter((t): t is TaskItem => t !== null);

            const isTodayCol = isSameDay(day, now);
            const showNowLine =
              isTodayCol && now.getHours() >= WEEK_START_HOUR && now.getHours() <= WEEK_END_HOUR;
            const weekNowTop = showNowLine
              ? (((now.getHours() - WEEK_START_HOUR) * 60 + now.getMinutes()) / 60) * WEEK_ROW_HEIGHT
              : 0;

            return (
              <div key={day.toISOString()} className="week-day-col">
                {showNowLine && (
                  <div className="week-now-line" style={{ top: weekNowTop }}>
                    <span className="week-now-dot" />
                  </div>
                )}
                {hours.map((h) => (
                  <div
                    key={h}
                    className="week-slot-cell"
                    style={{ height: WEEK_ROW_HEIGHT }}
                    onClick={() => onQuickCreateOnDate(day, h)}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes('text/cadence-task-id')) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }
                    }}
                    onDrop={(e) => {
                      const taskId = e.dataTransfer.getData('text/cadence-task-id');
                      if (taskId) {
                        e.preventDefault();
                        onDropTaskToSlot(taskId, day, h);
                      }
                    }}
                    title={`Click to add or drop a task at ${String(h).padStart(2, '0')}:00`}
                  />
                ))}

                {dayTasks.map((task) => {
                  const start = new Date(task.startIso);
                  const end = new Date(task.endIso);
                  if (start.getHours() < WEEK_START_HOUR || start.getHours() > WEEK_END_HOUR) return null;
                  const minsFrom6 = (start.getHours() - WEEK_START_HOUR) * 60 + start.getMinutes();
                  const durMins = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000));
                  const top = (minsFrom6 / 60) * WEEK_ROW_HEIGHT;
                  const height = Math.max(22, (durMins / 60) * WEEK_ROW_HEIGHT - 2);
                  const accent = getCategoryAccent(task.category, task.completed);
                  const isDragging = dragPreview?.taskId === task.id;
                  const travelMins = !task.completed ? task.travelBufferMinutes ?? 0 : 0;
                  const travelHeight = travelMins > 0 ? Math.max(12, (travelMins / 60) * WEEK_ROW_HEIGHT) : 0;
                  const travelTop = Math.max(0, top - travelHeight);

                  return (
                    <div key={`${task.id}-${day.toISOString()}`}>
                      {travelHeight > 0 && (
                        <div
                          className="travel-buffer-tail week"
                          style={{ top: travelTop, height: Math.max(10, top - travelTop) }}
                          title={`${travelMins}m commute / travel buffer`}
                        />
                      )}
                      <div
                        role="button"
                        tabIndex={0}
                        className={`week-event-block ${task.completed ? 'completed' : ''} ${
                          isDragging ? 'dragging' : ''
                        }`}
                        style={{ top, height, borderLeftColor: accent }}
                        onPointerDown={(e) => startDrag(e, task, 'move')}
                        title={`Drag to move or resize · ${task.title} (${format(start, 'HH:mm')}–${format(
                          end,
                          'HH:mm'
                        )})`}
                      >
                        <span className="week-event-title">
                          {task.emoji ? `${task.emoji} ` : ''}
                          {task.title}
                        </span>
                        {isDragging && (
                          <span className="mono" style={{ fontSize: 9.5, color: 'var(--accent)' }}>
                            {format(start, 'HH:mm')}–{format(end, 'HH:mm')}
                          </span>
                        )}
                        <div
                          className="event-resize-handle"
                          onPointerDown={(e) => startDrag(e, task, 'resize')}
                          title="Drag to resize duration"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DayGrid({
  tasks,
  selectedDate,
  now,
  onSelectTask,
  onQuickCreateOnDate,
  onRescheduleTask,
  onDropTaskToSlot,
}: {
  tasks: TaskItem[];
  selectedDate: Date;
  now: Date;
  onSelectTask: (t: TaskItem) => void;
  onQuickCreateOnDate: (d: Date, hour?: number) => void;
  onRescheduleTask: (taskId: string, newStartIso: string, newEndIso: string) => void;
  onDropTaskToSlot: (taskId: string, targetDate: Date, targetHour: number) => void;
}) {
  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, idx) => START_HOUR + idx);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);

  const dayTasks = tasks
    .filter((t) => occursOnDate(t, selectedDate) && !t.allDay)
    .map((t) => {
      if (dragPreview && dragPreview.taskId === t.id) {
        return { ...t, startIso: dragPreview.startIso, endIso: dragPreview.endIso };
      }
      return projectTaskToDate(t, selectedDate);
    });

  const isToday = isSameDay(selectedDate, now);
  const nowMinutesFromStart = (now.getHours() - START_HOUR) * 60 + now.getMinutes();
  const showNowLine = isToday && nowMinutesFromStart >= 0 && nowMinutesFromStart <= (END_HOUR - START_HOUR + 1) * 60;
  const nowTop = (nowMinutesFromStart / 60) * DAY_ROW_HEIGHT;

  const startDrag = (
    e: ReactPointerEvent<HTMLElement>,
    task: TaskItem,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const origStartMs = new Date(task.startIso).getTime();
    const origEndMs = new Date(task.endIso).getTime();
    const durationMs = Math.max(15 * 60_000, origEndMs - origStartMs);
    const dayMinMs = startOfDay(selectedDate).getTime() + START_HOUR * 3600_000;
    const dayMaxMs = startOfDay(selectedDate).getTime() + (END_HOUR + 1) * 3600_000;
    let moved = false;
    let latestStartIso = task.startIso;
    let latestEndIso = task.endIso;

    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      if (Math.abs(dy) > 4) moved = true;
      if (!moved) return;

      const deltaMins = snapQuarterHours((dy / DAY_ROW_HEIGHT) * 60);
      if (mode === 'move') {
        const clampedStartMs = Math.max(
          dayMinMs,
          Math.min(dayMaxMs - durationMs, origStartMs + deltaMins * 60_000)
        );
        latestStartIso = new Date(clampedStartMs).toISOString();
        latestEndIso = new Date(clampedStartMs + durationMs).toISOString();
      } else {
        const nextEndMs = Math.max(
          origStartMs + 15 * 60_000,
          Math.min(dayMaxMs, origEndMs + deltaMins * 60_000)
        );
        latestStartIso = task.startIso;
        latestEndIso = new Date(nextEndMs).toISOString();
      }

      setDragPreview({
        taskId: task.id,
        mode,
        startIso: latestStartIso,
        endIso: latestEndIso,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragPreview(null);
      if (!moved) {
        onSelectTask(task);
      } else if (latestStartIso !== task.startIso || latestEndIso !== task.endIso) {
        onRescheduleTask(task.id, latestStartIso, latestEndIso);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="timeline-grid">
      {hours.map((hour) => (
        <div key={hour} className="timeline-hour-row">
          <span className="timeline-hour-label">{String(hour).padStart(2, '0')}:00</span>
          <div
            className="timeline-hour-slot clickable"
            onClick={() => onQuickCreateOnDate(selectedDate, hour)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('text/cadence-task-id')) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }
            }}
            onDrop={(e) => {
              const taskId = e.dataTransfer.getData('text/cadence-task-id');
              if (taskId) {
                e.preventDefault();
                onDropTaskToSlot(taskId, selectedDate, hour);
              }
            }}
            title={`Click to add or drop a task at ${String(hour).padStart(2, '0')}:00`}
          />
        </div>
      ))}

      {showNowLine && (
        <div className="timeline-now-line" style={{ top: `${nowTop}px` }}>
          <span className="timeline-now-dot" />
        </div>
      )}

      {dayTasks.map((task) => {
        const start = new Date(task.startIso);
        const end = new Date(task.endIso);
        const startMins = Math.max(0, (start.getHours() - START_HOUR) * 60 + start.getMinutes());
        const durationMins = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000));
        const top = (startMins / 60) * DAY_ROW_HEIGHT;
        const height = Math.max(26, (durationMins / 60) * DAY_ROW_HEIGHT - 4);
        const accent = getCategoryAccent(task.category, task.completed);
        const isDragging = dragPreview?.taskId === task.id;
        const travelMins = !task.completed ? task.travelBufferMinutes ?? 0 : 0;
        const travelHeight = travelMins > 0 ? Math.max(14, (travelMins / 60) * DAY_ROW_HEIGHT) : 0;
        const travelTop = Math.max(0, top + 2 - travelHeight);

        if (start.getHours() < START_HOUR || start.getHours() > END_HOUR) return null;

        return (
          <div key={task.id}>
            {travelHeight > 0 && (
              <div
                className="travel-buffer-tail"
                style={{ top: `${travelTop}px`, height: `${Math.max(10, top + 2 - travelTop)}px` }}
                title={`${travelMins}m commute / travel buffer`}
              >
                <span className="mono">Commute · {travelMins}m</span>
              </div>
            )}
            <div
              className={`timeline-event-block ${task.completed ? 'completed' : ''} ${
                isDragging ? 'dragging' : ''
              }`}
              style={{ top: `${top + 2}px`, height: `${height}px`, borderLeftColor: accent }}
              onPointerDown={(e) => startDrag(e, task, 'move')}
              title="Drag to move, drag bottom edge to resize, or click to inspect"
            >
              <div className="timeline-event-title">
                {task.emoji ? `${task.emoji} ` : ''}
                {task.title}
              </div>
              <div className="timeline-event-sub">
                {format(start, 'HH:mm')} – {format(end, 'HH:mm')}
                {task.location ? ` · ${task.location}` : ''}
                {task.recurrenceLabel ? ` · ${task.recurrenceLabel}` : ''}
              </div>
              <div
                className="event-resize-handle"
                onPointerDown={(e) => startDrag(e, task, 'resize')}
                title="Drag bottom edge to resize"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
