import { addDays, differenceInCalendarDays, format, isSameDay, startOfDay, startOfWeek } from 'date-fns';
import { Cake, Calendar, Clock, Sparkles, Sunrise, Volume2, X } from 'lucide-react';
import { useState } from 'react';
import { TaskItem } from '../types';
import { occursOnDate, projectTaskToDate } from '../utils/recurrence';
import { getNextOccurrenceDate, isPersonalTask } from './PersonalModal';

interface MorningBriefProps {
  bannerVisible: boolean;
  detailsOpen: boolean;
  tasks: TaskItem[];
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
  onOpenDetails: () => void;
  onDismissBanner: () => void;
  onCloseDetails: () => void;
  onSpeakBrief: (summaryText: string) => void;
}

export function MorningBrief({
  bannerVisible,
  detailsOpen,
  tasks,
  now,
  dayStartHour,
  dayEndHour,
  onOpenDetails,
  onDismissBanner,
  onCloseDetails,
  onSpeakBrief,
}: MorningBriefProps) {
  const [briefTab, setBriefTab] = useState<'today' | 'tomorrow'>(() =>
    now.getHours() >= 20 ? 'tomorrow' : 'today'
  );

  const todayTasks = tasks
    .filter((t) => occursOnDate(t, now))
    .map((t) => projectTaskToDate(t, now))
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

  const tomorrow = addDays(now, 1);
  const tomorrowTasks = tasks
    .filter((t) => occursOnDate(t, tomorrow))
    .map((t) => projectTaskToDate(t, tomorrow))
    .filter((t) => !t.completed)
    .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());

  const pendingToday = todayTasks.filter((t) => !t.completed);
  const completedToday = todayTasks.filter((t) => t.completed);
  const nextTask = pendingToday.find((t) => new Date(t.endIso).getTime() >= now.getTime()) || pendingToday[0];

  const upcomingDeadlines = tasks
    .filter((t) => !t.completed && t.deadlineIso)
    .filter((t) => {
      const days = differenceInCalendarDays(new Date(t.deadlineIso!), now);
      return days >= 0 && days <= 7;
    })
    .sort((a, b) => new Date(a.deadlineIso!).getTime() - new Date(b.deadlineIso!).getTime());

  const upcomingPersonal = tasks
    .filter(isPersonalTask)
    .map((t) => {
      const nextDate = getNextOccurrenceDate(t, now);
      const daysAway = differenceInCalendarDays(nextDate, startOfDay(now));
      return { task: t, nextDate, daysAway };
    })
    .filter((x) => x.daysAway >= 0 && x.daysAway <= 5)
    .sort((a, b) => a.daysAway - b.daysAway);

  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  let weekFocusMins = 0;
  let weekRoutineMins = 0;
  let weekTotalInstances = 0;
  let weekCompletedInstances = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    for (const t of tasks) {
      if (!occursOnDate(t, d)) continue;
      const proj = projectTaskToDate(t, d);
      const dur = Math.max(15, Math.round((new Date(proj.endIso).getTime() - new Date(proj.startIso).getTime()) / 60_000));
      weekTotalInstances += 1;
      if (proj.completed) weekCompletedInstances += 1;
      if (proj.category === 'focus') weekFocusMins += dur;
      if (proj.category === 'routine') weekRoutineMins += dur;
    }
  }
  const weekPct = weekTotalInstances > 0 ? Math.round((weekCompletedInstances / weekTotalInstances) * 100) : 0;

  const scheduledMins = pendingToday.reduce((sum, t) => {
    const mins = Math.max(15, Math.round((new Date(t.endIso).getTime() - new Date(t.startIso).getTime()) / 60_000));
    return sum + mins;
  }, 0);
  const totalDayMins = Math.max(60, (dayEndHour - dayStartHour) * 60);
  const freeHours = Math.max(0, (totalDayMins - scheduledMins) / 60);

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const lifeAdminNote =
    upcomingPersonal.length > 0
      ? ` Heads up: ${upcomingPersonal[0].task.title} is ${
          upcomingPersonal[0].daysAway === 0
            ? 'today'
            : upcomingPersonal[0].daysAway === 1
              ? 'tomorrow'
              : `in ${upcomingPersonal[0].daysAway} days`
        }.`
      : '';

  const spokenSummary =
    briefTab === 'tomorrow'
      ? `Tomorrow, ${format(tomorrow, 'EEEE')}, you have ${tomorrowTasks.length} scheduled item${
          tomorrowTasks.length === 1 ? '' : 's'
        }.${tomorrowTasks[0] ? ` First up is ${tomorrowTasks[0].title} at ${format(new Date(tomorrowTasks[0].startIso), 'h:mm a')}.` : ''}`
      : pendingToday.length === 0
        ? `${greeting}. Your calendar is completely clear today.${lifeAdminNote}`
        : `${greeting}. You have ${pendingToday.length} task${pendingToday.length > 1 ? 's' : ''} today. ${
            nextTask ? `Next up is ${nextTask.title} at ${format(new Date(nextTask.startIso), 'h:mm a')}.` : ''
          } You have about ${freeHours.toFixed(1)} free hours left.${lifeAdminNote}`;

  return (
    <>
      {bannerVisible && (
        <div className="brief-banner-wrap">
          <div
            className="brief-banner"
            role="button"
            tabIndex={0}
            onClick={onOpenDetails}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onOpenDetails();
            }}
          >
            <div className="brief-banner-left">
              <span className="brief-icon-badge">
                <Sunrise size={15} />
              </span>
              <div>
                <div className="brief-banner-title">
                  {greeting} — Today&apos;s Brief ({pendingToday.length} task
                  {pendingToday.length === 1 ? '' : 's'})
                  {upcomingPersonal.length > 0
                    ? ` · ${upcomingPersonal[0].task.title} (${
                        upcomingPersonal[0].daysAway === 0 ? 'Today!' : `in ${upcomingPersonal[0].daysAway}d`
                      })`
                    : ''}
                </div>
                <div className="brief-banner-sub">
                  {nextTask
                    ? `Next: ${nextTask.title} at ${format(new Date(nextTask.startIso), 'HH:mm')} · Tap for full brief`
                    : 'Clear day ahead · Tap for overview'}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="mini-icon-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDismissBanner();
              }}
              aria-label="Dismiss morning brief banner"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {detailsOpen && (
        <div className="modal-backdrop" onClick={onCloseDetails}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <div>
                <div className="brief-kicker">
                  <Sunrise size={13} />
                  <span>Daily Briefing · {format(now, 'EEEE, MMM d')}</span>
                </div>
                <h2 className="modal-title" style={{ marginTop: 4 }}>
                  {greeting}
                </h2>
              </div>
              <button type="button" className="mini-icon-btn" onClick={onCloseDetails} aria-label="Close briefing">
                <X size={18} />
              </button>
            </div>

            <div className="segmented" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={briefTab === 'today' ? 'active' : ''}
                onClick={() => setBriefTab('today')}
              >
                Today ({pendingToday.length})
              </button>
              <button
                type="button"
                className={briefTab === 'tomorrow' ? 'active' : ''}
                onClick={() => setBriefTab('tomorrow')}
              >
                Tomorrow Preview ({tomorrowTasks.length})
              </button>
            </div>

            {briefTab === 'today' ? (
              <>
                <div className="brief-stats-row">
                  <div className="brief-stat">
                    <div className="brief-stat-num mono">{pendingToday.length}</div>
                    <div className="brief-stat-label">Remaining</div>
                  </div>
                  <div className="brief-stat">
                    <div className="brief-stat-num mono">{completedToday.length}</div>
                    <div className="brief-stat-label">Done Today</div>
                  </div>
                  <div className="brief-stat">
                    <div className="brief-stat-num mono">{freeHours.toFixed(1)}h</div>
                    <div className="brief-stat-label">Open Time</div>
                  </div>
                </div>

                <div className="weekly-pulse-bar mono">
                  <span>This week: {(weekFocusMins / 60).toFixed(1)}h focus</span>
                  <span>·</span>
                  <span>{(weekRoutineMins / 60).toFixed(1)}h routine</span>
                  <span>·</span>
                  <span>{weekPct}% completed</span>
                </div>

                {upcomingPersonal.length > 0 && (
                  <div className="brief-section">
                    <div className="settings-section-label">Upcoming Personal Occasions (Next 5 Days)</div>
                    <div className="brief-list">
                      {upcomingPersonal.map(({ task, nextDate, daysAway }) => (
                        <div key={task.id} className="brief-item">
                          <Cake size={13} color="var(--accent)" />
                          <span className="brief-item-title">{task.title}</span>
                          <span className="meta-chip deadline">
                            {daysAway === 0 ? 'Today!' : `In ${daysAway}d · ${format(nextDate, 'MMM d')}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="brief-section">
                  <div className="settings-section-label">Today&apos;s Lineup</div>
                  {pendingToday.length === 0 ? (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '8px 0' }}>
                      No tasks scheduled for today yet. Speak or add tasks below to build your day.
                    </div>
                  ) : (
                    <div className="brief-list">
                      {pendingToday.map((t) => (
                        <div key={t.id} className="brief-item">
                          <span className="mono brief-item-time">{format(new Date(t.startIso), 'HH:mm')}</span>
                          <span className="brief-item-title">{t.title}</span>
                          {t.recurrenceLabel && <span className="meta-chip">{t.recurrenceLabel}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {upcomingDeadlines.length > 0 && (
                  <div className="brief-section">
                    <div className="settings-section-label">Approaching Deadlines</div>
                    <div className="brief-list">
                      {upcomingDeadlines.map((d) => (
                        <div key={d.id} className="brief-item">
                          <Calendar size={13} color="var(--accent)" />
                          <span className="brief-item-title">{d.title}</span>
                          <span className="meta-chip deadline">
                            {isSameDay(new Date(d.deadlineIso!), now)
                              ? 'Today'
                              : format(new Date(d.deadlineIso!), 'MMM d')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="brief-section">
                <div className="settings-section-label">
                  Tomorrow · {format(tomorrow, 'EEEE, MMM d')}
                </div>
                {tomorrowTasks.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '12px 0' }}>
                    Nothing scheduled for tomorrow yet. Speak a brain dump below to plan tomorrow in seconds.
                  </div>
                ) : (
                  <div className="brief-list">
                    {tomorrowTasks.map((t) => (
                      <div key={t.id} className="brief-item">
                        <span className="mono brief-item-time">{format(new Date(t.startIso), 'HH:mm')}</span>
                        <span className="brief-item-title">{t.title}</span>
                        {t.hardAlarm && <span className="meta-chip deadline">Hard Alarm</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="brief-footer">
              <button
                type="button"
                className="icon-btn"
                onClick={() => onSpeakBrief(spokenSummary)}
                title="Read briefing aloud"
              >
                <Volume2 size={14} />
                <span>Read Aloud</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  <Sparkles size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                  Toggleable in Settings
                </span>
                <button type="button" className="icon-btn primary" onClick={onCloseDetails}>
                  <Clock size={13} />
                  <span>Got it</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
