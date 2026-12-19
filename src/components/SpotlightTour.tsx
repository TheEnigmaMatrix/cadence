import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface TourStep {
  target: string;
  title: string;
  body: string;
  tips: string[];
}

export const TOUR_STEPS: TourStep[] = [
  {
    target: 'mic',
    title: '1 · Unlimited Voice AI & Smart Parser',
    body: 'Tap the mic and speak freely—no silence cutoff and no time limit. Tap Stop (■) when done, or Cancel (X) to discard.',
    tips: [
      'Smart Timetable: "Tomorrow dentist, pick Misa at 3pm, study 2 hours"',
      'Countdowns & Recurring: "In 20 minutes turn off stove" · "Yoga every Mon & Wed 6pm"',
      'Inbox Triage: Mixed dumps ("Pay wifi bill, 5 DSA questions, call Sam 5pm") open a quick bucket sorter',
    ],
  },
  {
    target: 'tabs',
    title: '2 · Today, Scheduled, Flex Queue & Done',
    body: 'Timed commitments stay on your calendar, while open quantity goals stay tidy inside Flex Queue until you have a free slot.',
    tips: [
      'Say "Solve 5 DSA questions today" → lands in Flex Queue with − / +1 counters',
      'Cadence nudges you automatically during open 25+ min gaps in your day',
      'Drag any Flex Queue card straight onto Month, Week, or Day slots to schedule it',
    ],
  },
  {
    target: 'tasks-panel',
    title: '3 · Habit Chains, Streak Freeze & Running Late',
    body: 'Track daily progress visually and recover smoothly whenever life gets busy—zero guilt.',
    tips: [
      '14-Day Chain: Repeating habits show green completion dots and your streak count',
      'Rest Freeze (❄): Tap Freeze on sick or rest days to pause without losing your streak',
      'Running Late (+30m / +1h) & Overdue Rollover shift flexible blocks around Fixed Anchors',
    ],
  },
  {
    target: 'calendar',
    title: '4 · Month / Week / Day + Commute Buffers',
    body: 'Tap the Month or Year title for a quick grid jump, or drag events directly to rearrange your week.',
    tips: [
      'Drag Month pills between dates (keeps clock time) or drag/resize blocks in Week & Day views',
      'Recurring changes ask: update "Only This Day" or the "Entire Series"',
      'Locations & transit keywords add a hatched Commute Buffer tail ahead of start time',
    ],
  },
  {
    target: 'templates',
    title: '5 · One-Tap Day Templates',
    body: 'Load structured daily blueprints onto any calendar date in one tap instead of building every day from scratch.',
    tips: [
      'Includes Work / College Day, Exam Sprint, and Balanced Weekend blueprints',
      'Save any well-planned day as your own reusable Custom Template',
    ],
  },
  {
    target: 'free-slots',
    title: '6 · Instant Free Slots Share',
    body: 'Find every open 45+ minute window across the next 3–7 days while automatically respecting your saved sleep and work hours.',
    tips: [
      'Copy formatted availability bullets in 1 click to paste into WhatsApp or email',
    ],
  },
  {
    target: 'legend',
    title: '7 · Color-Coded Task Categories',
    body: 'Click any legend pill to filter your calendar grid by focus mode, deadlines, routines, or personal life.',
    tips: [
      'Customize every category color palette inside Settings → Appearance',
    ],
  },
  {
    target: 'scan',
    title: '8 · AI Schedule Scanner (Photo & Text)',
    body: 'Got a college timetable, flight ticket, wedding invite, or messy sticky note? Let AI extract every slot cleanly.',
    tips: [
      'Upload a screenshot for Gemini Vision extraction—or paste lines offline',
      'Review and uncheck any detected items before batch-importing onto your calendar',
    ],
  },
  {
    target: 'pulse',
    title: '9 · Weekly Pulse & Self-Learning Energy',
    body: 'Inspect a 30-second 7-day time breakdown and let Cadence learn when you actually finish work best.',
    tips: [
      'Donut breakdown across Focus, Routines, Personal, Urgent, and Commute hours',
      'Suggests updating your Peak Focus Window if your completion rate peaks at another hour',
    ],
  },
  {
    target: 'palette',
    title: '10 · Command Palette (Ctrl+K) & Undo (Ctrl+Z)',
    body: 'Jump anywhere or fix mistakes in a split second from keyboard or touch.',
    tips: [
      'Ctrl+K / Cmd+K opens the quick action launcher; Search scans notes and checklists',
      'Undo button (or Ctrl+Z) reverts up to 15 recent calendar, drag, or AI changes',
    ],
  },
  {
    target: 'personal',
    title: '11 · Personal Milestones & 4-Day Advance Prep',
    body: 'Keep birthdays, marriage anniversaries, monthly bills, and renewals separate from daily clutter.',
    tips: [
      'Saying "Tomorrow is Mama\'s birthday" prompts to save it recurring in Personal',
      'Optionally schedules a 4-day early reminder so you never forget gifts or payments',
    ],
  },
  {
    target: 'clock',
    title: '12 · Smart Clock, Focus Time-Pie & 4 Soundscapes',
    body: 'Built-in Pomodoro timer, standalone alarms, stopwatch, and world clock—plus distraction-free Focus Zen Mode.',
    tips: [
      'Switch between progress Ring and shrinking Visual Time-Pie inside Focus Zen',
      'Play synthesized offline Brown Noise, Soft Rain, Café Murmur, or Fireplace audio',
      'Link a Flex Queue goal inside Zen Mode to tap +1 progress as you finish problems',
    ],
  },
  {
    target: 'brief',
    title: '13 · Morning Brief, Hard Alarms & Math Unlock',
    body: 'Start every morning with a clean daily briefing (with Read Aloud & Tomorrow Preview) and un-ignorable alerts.',
    tips: [
      'Hard Alarms fire escalating alerts at 60m → 30m → 10m → start time',
      'Requires solving a 2-digit math check or holding 1.5s to dismiss so you don\'t oversleep',
    ],
  },
  {
    target: 'new-btn',
    title: '14 · Checklists, Photos & WhatsApp Invite Cards',
    body: 'Click New (or any task card) to attach rich context, sub-checklists, and share polished invitations.',
    tips: [
      'Pick custom emoji badges, locations, commute tails, URLs, and compressed photo tickets',
      'Tap the Share icon on any event to generate a themed WhatsApp PNG card + .ics invite',
    ],
  },
  {
    target: 'theme-btn',
    title: '15 · 7 Stylized Themes & Gallery Wallpaper',
    body: 'Switch Light/Dark here, or open Settings → Appearance to completely transform Cadence\'s atmosphere.',
    tips: [
      'Themes: Anime Twilight, Minecraft Pixel Craft, Winter Snow (Snowman/Santa), Sakura, Starry, Sage & Warm Paper',
      'Upload any Gallery Photo as a custom background wallpaper with live blur & dim sliders',
    ],
  },
  {
    target: 'settings',
    title: '16 · Vault Backups, Protected Proxy & Android APK',
    body: 'Your calendar stays 100% private on-device with zero trackers, automatic safety snapshots, and encrypted proxy AI.',
    tips: [
      'Data Safety: Export/Restore full .cadence.json Vaults, 3 rolling Auto-Snapshots, or Wipe Data',
      'Sync & Offline: Scan QR for Wi-Fi LAN / offline snapshot sync and installable PWA',
      'Android APK Exclusives: Doze-proof AlarmManager, Quick Settings Voice Tile & themed Home Widget',
    ],
  },
];

interface SpotlightTourProps {
  open: boolean;
  onFinish: () => void;
  onSkip: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function SpotlightTour({ open, onFinish, onSkip }: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);

  const currentStep = TOUR_STEPS[stepIdx];

  useEffect(() => {
    if (!open) {
      setStepIdx(0);
      return;
    }

    const measure = () => {
      let el = document.querySelector(`[data-tour="${currentStep.target}"]`) as HTMLElement | null;
      let r = el ? el.getBoundingClientRect() : null;
      if (!el || !r || (r.width === 0 && r.height === 0)) {
        el = document.querySelector('[data-tour="tools-btn"]') as HTMLElement | null;
        r = el ? el.getBoundingClientRect() : null;
      }
      if (!el || !r || (r.width === 0 && r.height === 0)) {
        setRect(null);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      r = el.getBoundingClientRect();
      setRect({
        top: r.top - 6,
        left: r.left - 6,
        width: r.width + 12,
        height: r.height + 12,
      });
    };

    const t = window.setTimeout(measure, 90);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIdx, currentStep.target]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
      else if (e.key === 'ArrowRight') {
        if (stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
        else onFinish();
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, onFinish, onSkip]);

  if (!open) return null;

  const vw = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 768;

  const cardWidth = Math.min(410, vw - 24);
  const estCardHeight = 320;
  const targetCenterX = rect ? rect.left + rect.width / 2 : vw / 2;
  const targetCenterY = rect ? rect.top + rect.height / 2 : vh / 2;

  const placeBelow = rect ? rect.top < vh * 0.45 : false;
  const rawTop = rect
    ? placeBelow
      ? rect.top + rect.height + 24
      : rect.top - estCardHeight - 18
    : vh / 2 - estCardHeight / 2;
  const cardTop = Math.max(12, Math.min(vh - estCardHeight - 12, rawTop));
  const cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, targetCenterX - cardWidth / 2));

  const arrowStartX = cardLeft + cardWidth / 2;
  const arrowStartY = placeBelow ? cardTop - 2 : cardTop + estCardHeight;
  const arrowEndX = targetCenterX;
  const arrowEndY = rect ? (placeBelow ? rect.top + rect.height + 4 : rect.top - 4) : targetCenterY;
  const ctrlX = (arrowStartX + arrowEndX) / 2 + (arrowStartX < arrowEndX ? -24 : 24);
  const ctrlY = (arrowStartY + arrowEndY) / 2;

  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="Interactive App Guide">
      {rect && (
        <div
          className="tour-spotlight-ring"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}

      {rect && (
        <svg className="tour-arrow-svg" width={vw} height={vh} aria-hidden="true">
          <defs>
            <marker id="tour-arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="var(--accent)" />
            </marker>
          </defs>
          <path
            d={`M ${arrowStartX} ${arrowStartY} Q ${ctrlX} ${ctrlY} ${arrowEndX} ${arrowEndY}`}
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeDasharray="5 4"
            fill="none"
            markerEnd="url(#tour-arrowhead)"
          />
        </svg>
      )}

      <div className="tour-card" style={{ top: cardTop, left: cardLeft, width: cardWidth }}>
        <div className="tour-card-top">
          <span className="tour-badge">
            <Sparkles size={12} />
            <span>
              Guide {stepIdx + 1} of {TOUR_STEPS.length}
            </span>
          </span>
          <button type="button" className="tour-skip-btn" onClick={onSkip}>
            <span>Skip tour</span>
            <X size={13} />
          </button>
        </div>

        <h3 className="tour-title">{currentStep.title}</h3>
        <p className="tour-body">{currentStep.body}</p>

        <ul className="tour-tips">
          {currentStep.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>

        <div className="tour-footer">
          <div className="tour-dots" role="tablist" aria-label="Guide steps">
            {TOUR_STEPS.map((st, i) => (
              <button
                key={st.title}
                type="button"
                aria-label={`Go to ${st.title}`}
                className={`tour-dot ${i === stepIdx ? 'active' : ''}`}
                onClick={() => setStepIdx(i)}
                title={st.title}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            {stepIdx > 0 && (
              <button type="button" className="icon-btn" onClick={() => setStepIdx((i) => i - 1)}>
                <ArrowLeft size={13} />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn primary"
              onClick={() => {
                if (isLast) onFinish();
                else setStepIdx((i) => i + 1);
              }}
            >
              <span>{isLast ? 'Finish' : 'Next'}</span>
              {!isLast && <ArrowRight size={13} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
