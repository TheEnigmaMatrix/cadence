import { format } from 'date-fns';
import { Check, Image as ImageIcon, Link2, Plus, Share2, Trash2, X } from 'lucide-react';
import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { inferTaskEmoji } from '../services/aiParser';
import { resizeImageFileToDataUrl } from '../styles/themes';
import { ChecklistItem, TaskAttachment, TaskCategory, TaskItem } from '../types';
import { sanitizeExternalUrl, sanitizeImageDataUrl } from '../utils/security';

const EMOJI_CHOICES = ['📌', '🎯', '🏋️', '✈️', '🩺', '📚', '💻', '🎂', '🛒', '📞', '💳', '☕'];

interface EventModalProps {
  open: boolean;
  editingTask: TaskItem | null;
  initialDate: Date;
  initialHour?: number;
  defaultReminderMinutes: number;
  onSaveNew: (draft: {
    title: string;
    startIso: string;
    endIso: string;
    reminderMinutes: number;
    category: TaskCategory;
    recurrenceRule?: string;
    recurrenceLabel?: string;
    notes?: string;
    checklist?: ChecklistItem[];
    isFixed?: boolean;
    hardAlarm?: boolean;
    isBacklog?: boolean;
    targetCount?: number;
    emoji?: string;
    location?: string;
    travelBufferMinutes?: number;
    attachments?: TaskAttachment[];
  }) => void;
  onUpdateExisting: (taskId: string, patch: Partial<TaskItem>) => void;
  onToggleComplete: (task: TaskItem) => void;
  onDuplicateTomorrow?: (task: TaskItem) => void;
  onShare?: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
  onClose: () => void;
}

export function EventModal({
  open,
  editingTask,
  initialDate,
  initialHour,
  defaultReminderMinutes,
  onSaveNew,
  onUpdateExisting,
  onToggleComplete,
  onDuplicateTomorrow,
  onShare,
  onDelete,
  onClose,
}: EventModalProps) {
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [reminderMinutes, setReminderMinutes] = useState(defaultReminderMinutes);
  const [category, setCategory] = useState<TaskCategory>('personal');
  const [repeatDays, setRepeatDays] = useState<'none' | 'daily_7' | 'daily_21' | 'weekdays'>('none');
  const [notes, setNotes] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newStepText, setNewStepText] = useState('');
  const [isFixed, setIsFixed] = useState(false);
  const [hardAlarm, setHardAlarm] = useState(false);
  const [isBacklog, setIsBacklog] = useState(false);
  const [targetCount, setTargetCount] = useState('');
  const [emoji, setEmoji] = useState('📌');
  const [location, setLocation] = useState('');
  const [travelBufferMinutes, setTravelBufferMinutes] = useState(0);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const attachFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      const start = new Date(editingTask.startIso);
      const end = new Date(editingTask.endIso);
      setTitle(editingTask.title);
      setDateStr(format(start, 'yyyy-MM-dd'));
      setStartTime(format(start, 'HH:mm'));
      setEndTime(format(end, 'HH:mm'));
      setReminderMinutes(editingTask.reminderMinutes);
      setCategory(editingTask.category);
      setRepeatDays('none');
      setNotes(editingTask.notes || '');
      setChecklist(editingTask.checklist || []);
      setIsFixed(Boolean(editingTask.isFixed));
      setHardAlarm(Boolean(editingTask.hardAlarm));
      setIsBacklog(Boolean(editingTask.isBacklog));
      setTargetCount(editingTask.targetCount ? String(editingTask.targetCount) : '');
      setEmoji(editingTask.emoji || inferTaskEmoji(editingTask.title, editingTask.category));
      setLocation(editingTask.location || '');
      setTravelBufferMinutes(editingTask.travelBufferMinutes || 0);
      setAttachments(editingTask.attachments || []);
    } else {
      const h = initialHour ?? 10;
      const startH = String(h).padStart(2, '0');
      const endH = String(Math.min(23, h + 1)).padStart(2, '0');
      setTitle('');
      setDateStr(format(initialDate, 'yyyy-MM-dd'));
      setStartTime(`${startH}:00`);
      setEndTime(`${endH}:00`);
      setReminderMinutes(defaultReminderMinutes);
      setCategory('personal');
      setRepeatDays('none');
      setNotes('');
      setChecklist([]);
      setIsFixed(false);
      setHardAlarm(false);
      setIsBacklog(false);
      setTargetCount('');
      setEmoji('📌');
      setLocation('');
      setTravelBufferMinutes(0);
      setAttachments([]);
    }
    setNewStepText('');
    setLinkUrlInput('');
  }, [open, editingTask, initialDate, initialHour, defaultReminderMinutes]);

  if (!open) return null;

  const addChecklistStep = () => {
    const cleaned = newStepText.trim();
    if (!cleaned) return;
    setChecklist((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text: cleaned, done: false },
    ]);
    setNewStepText('');
  };

  const handleStepKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addChecklistStep();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateStr) return;

    const startDate = new Date(`${dateStr}T${startTime}:00`);
    let endDate = new Date(`${dateStr}T${endTime}:00`);
    if (endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(startDate.getTime() + 45 * 60_000);
    }

    const finalChecklist = checklist.length > 0 ? checklist : undefined;
    const finalAttachments = attachments.length > 0 ? attachments : undefined;
    const parsedTarget = targetCount.trim() ? Math.max(1, parseInt(targetCount, 10) || 1) : undefined;
    const cleanedLoc = location.trim() || undefined;
    const cleanedBuffer = travelBufferMinutes > 0 ? travelBufferMinutes : undefined;

    if (editingTask) {
      onUpdateExisting(editingTask.id, {
        title: title.trim(),
        startIso: startDate.toISOString(),
        endIso: endDate.toISOString(),
        reminderMinutes,
        category,
        notes: notes.trim() || undefined,
        checklist: finalChecklist,
        isFixed,
        hardAlarm,
        isBacklog,
        targetCount: parsedTarget,
        completedCount: parsedTarget ? editingTask.completedCount ?? 0 : undefined,
        emoji,
        location: cleanedLoc,
        travelBufferMinutes: cleanedBuffer,
        attachments: finalAttachments,
      });
      onClose();
      return;
    }

    let recurrenceRule: string | undefined;
    let recurrenceLabel: string | undefined;
    if (repeatDays === 'daily_7') {
      recurrenceRule = 'RRULE:FREQ=DAILY;COUNT=7';
      recurrenceLabel = 'Daily · 7 days';
    } else if (repeatDays === 'daily_21') {
      recurrenceRule = 'RRULE:FREQ=DAILY;COUNT=21';
      recurrenceLabel = 'Daily · 21 days';
    } else if (repeatDays === 'weekdays') {
      recurrenceRule = 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;COUNT=20';
      recurrenceLabel = 'Weekdays';
    }

    onSaveNew({
      title: title.trim(),
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      reminderMinutes,
      category: recurrenceRule ? 'routine' : category,
      recurrenceRule,
      recurrenceLabel,
      notes: notes.trim() || undefined,
      checklist: finalChecklist,
      isFixed,
      hardAlarm,
      isBacklog,
      targetCount: parsedTarget,
      emoji,
      location: cleanedLoc,
      travelBufferMinutes: cleanedBuffer,
      attachments: finalAttachments,
    });
    onClose();
  };

  const handleAttachPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await resizeImageFileToDataUrl(file, 960, 0.78);
      setAttachments((prev) => [
        ...prev,
        {
          id: `att-${Date.now()}`,
          name: file.name,
          kind: 'image',
          url,
          addedAtIso: new Date().toISOString(),
        },
      ]);
    } catch {
      // ignore invalid image
    } finally {
      e.target.value = '';
    }
  };

  const handleAddLink = () => {
    const raw = linkUrlInput.trim();
    if (!raw) return;
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    const safe = sanitizeExternalUrl(candidate);
    if (!safe) {
      setLinkUrlInput('');
      return;
    }
    setAttachments((prev) => [
      ...prev,
      {
        id: `att-${Date.now()}`,
        name: raw.replace(/^https?:\/\//i, '').slice(0, 32),
        kind: 'link',
        url: safe,
        addedAtIso: new Date().toISOString(),
      },
    ]);
    setLinkUrlInput('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="modal-title">{editingTask ? 'Event Details' : 'New Event'}</h2>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="ev-title">
              Title
            </label>
            <input
              id="ev-title"
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Gym session, Pack for flight"
              autoFocus
              required
            />
            <div className="emoji-picker-row">
              {EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  className={`emoji-chip-btn ${emoji === em ? 'active' : ''}`}
                  onClick={() => setEmoji(em)}
                  title="Pick event badge"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 10 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="ev-location">
                Location (optional)
              </label>
              <input
                id="ev-location"
                type="text"
                className="text-input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Terminal 2, Clinic, Room 204"
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="ev-travel">
                Commute Buffer
              </label>
              <select
                id="ev-travel"
                className="select-input"
                value={travelBufferMinutes}
                onChange={(e) => setTravelBufferMinutes(Number(e.target.value))}
              >
                <option value={0}>No commute tail</option>
                <option value={15}>15 min prior</option>
                <option value={20}>20 min prior</option>
                <option value={30}>30 min prior</option>
                <option value={45}>45 min prior</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 10 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="ev-date">
                Date
              </label>
              <input
                id="ev-date"
                type="date"
                className="text-input mono"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="ev-start">
                Start
              </label>
              <input
                id="ev-start"
                type="time"
                className="text-input mono"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="ev-end">
                End
              </label>
              <input
                id="ev-end"
                type="time"
                className="text-input mono"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="ev-cat">
                Type
              </label>
              <select
                id="ev-cat"
                className="select-input"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
              >
                <option value="personal">Personal</option>
                <option value="focus">Focus Block</option>
                <option value="routine">Routine</option>
                <option value="deadline">Deadline / Prep</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="ev-alarm">
                Pre-Alarm
              </label>
              <select
                id="ev-alarm"
                className="select-input"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value))}
              >
                <option value={10}>10 min before</option>
                <option value={15}>15 min before</option>
                <option value={30}>30 min before</option>
                <option value={60}>1 hour before</option>
                <option value={1440}>1 day before</option>
              </select>
            </div>
          </div>

          {!editingTask && (
            <div className="field-group">
              <label className="field-label" htmlFor="ev-repeat">
                Repeat
              </label>
              <select
                id="ev-repeat"
                className="select-input"
                value={repeatDays}
                onChange={(e) => setRepeatDays(e.target.value as typeof repeatDays)}
              >
                <option value="none">Does not repeat</option>
                <option value="daily_7">Every day for 7 days</option>
                <option value="daily_21">Every day for 3 weeks (21 days)</option>
                <option value="weekdays">Every weekday (Mon–Fri)</option>
              </select>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
            <label className="inline-check-item" style={{ padding: '8px 10px', border: '1px solid var(--border-hairline)', borderRadius: 6, background: 'var(--bg-canvas)' }}>
              <input
                type="checkbox"
                checked={isFixed}
                onChange={(e) => setIsFixed(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Fixed Anchor (cannot be auto-moved)</span>
            </label>
            <label className="inline-check-item" style={{ padding: '8px 10px', border: '1px solid var(--border-hairline)', borderRadius: 6, background: 'var(--bg-canvas)' }}>
              <input
                type="checkbox"
                checked={hardAlarm}
                onChange={(e) => setHardAlarm(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Hard Alarm (60m → 30m → 10m)</span>
            </label>
            <label className="inline-check-item" style={{ padding: '8px 10px', border: '1px solid var(--border-hairline)', borderRadius: 6, background: 'var(--bg-canvas)' }}>
              <input
                type="checkbox"
                checked={isBacklog}
                onChange={(e) => setIsBacklog(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Keep in Flex Queue (hide from calendar)</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', border: '1px solid var(--border-hairline)', borderRadius: 6, background: 'var(--bg-canvas)' }}>
              <span style={{ fontSize: 12 }}>Target count:</span>
              <input
                type="number"
                min={1}
                max={200}
                className="text-input mono"
                style={{ height: 28, width: 70 }}
                value={targetCount}
                onChange={(e) => setTargetCount(e.target.value)}
                placeholder="e.g. 5"
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Sub-Checklist ({checklist.filter((c) => c.done).length}/{checklist.length})</label>
            <div className="checklist-builder">
              {checklist.map((item) => (
                <div key={item.id} className="checklist-row">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() =>
                      setChecklist((prev) =>
                        prev.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
                      )
                    }
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span className={item.done ? 'checklist-done-text' : ''} style={{ flex: 1, fontSize: 13 }}>
                    {item.text}
                  </span>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                    aria-label="Remove step"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              <div style={{ display: 'flex', gap: 6, marginTop: checklist.length > 0 ? 6 : 0 }}>
                <input
                  type="text"
                  className="text-input"
                  value={newStepText}
                  onChange={(e) => setNewStepText(e.target.value)}
                  onKeyDown={handleStepKeyDown}
                  placeholder="Add a step (e.g. Pack passport, charger)…"
                  style={{ height: 34 }}
                />
                <button type="button" className="icon-btn" onClick={addChecklistStep}>
                  <Plus size={14} />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ev-notes">
              Notes &amp; Details
            </label>
            <textarea
              id="ev-notes"
              className="textarea-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write extra context, room numbers, or reminders…"
            />
          </div>

          <div className="field-group">
            <label className="field-label">Photos &amp; Links ({attachments.length})</label>
            <input
              ref={attachFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleAttachPhoto}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: attachments.length > 0 ? 8 : 0 }}>
              <button
                type="button"
                className="icon-btn"
                style={{ height: 32 }}
                onClick={() => attachFileRef.current?.click()}
              >
                <ImageIcon size={13} />
                <span>Attach Photo</span>
              </button>
              <input
                type="text"
                className="text-input"
                style={{ height: 32, flex: 1, minWidth: 160 }}
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
                placeholder="Paste URL (ticket, syllabus, docs)…"
              />
              <button
                type="button"
                className="icon-btn"
                style={{ height: 32 }}
                disabled={!linkUrlInput.trim()}
                onClick={handleAddLink}
              >
                <Link2 size={13} />
                <span>Add Link</span>
              </button>
            </div>
            {attachments.length > 0 && (
              <div className="attachment-strip">
                {attachments.map((att) => {
                  const safeImg = att.kind === 'image' ? sanitizeImageDataUrl(att.url) : null;
                  const safeHref = att.kind === 'link' ? sanitizeExternalUrl(att.url) : null;
                  if (att.kind === 'image' && !safeImg) return null;
                  if (att.kind === 'link' && !safeHref) return null;
                  return (
                    <div key={att.id} className="attachment-pill">
                      {safeImg ? (
                        <a href={safeImg} target="_blank" rel="noopener noreferrer" className="attachment-link">
                          <img src={safeImg} alt={att.name} className="attachment-thumb" />
                          <span>{att.name.slice(0, 18)}</span>
                        </a>
                      ) : (
                        <a href={safeHref!} target="_blank" rel="noopener noreferrer" className="attachment-link">
                          <Link2 size={12} />
                          <span>{att.name}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        className="mini-icon-btn"
                        onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                        aria-label="Remove attachment"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
            {editingTask ? (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    onToggleComplete(editingTask);
                    onClose();
                  }}
                >
                  <Check size={14} />
                  <span>{editingTask.completed ? 'Reopen' : 'Mark Done'}</span>
                </button>
                {onShare && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      onShare(editingTask);
                      onClose();
                    }}
                    title="Create WhatsApp invite card & .ics"
                  >
                    <Share2 size={14} />
                    <span>Invite</span>
                  </button>
                )}
                {onDuplicateTomorrow && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      onDuplicateTomorrow(editingTask);
                      onClose();
                    }}
                    title="Copy this event to tomorrow"
                  >
                    <span>+1 Day</span>
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn accent-outline"
                  onClick={() => {
                    onDelete(editingTask);
                    onClose();
                  }}
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
              </div>
            ) : (
              <span />
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="icon-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="icon-btn primary">
                {editingTask ? 'Save Changes' : 'Add Event'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
