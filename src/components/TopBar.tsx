import { Camera, Command, Heart, Moon, Plus, Search, Settings, Sun, Sunrise, Timer, TrendingUp, Undo2 } from 'lucide-react';

import { AiMode } from '../services/aiEndpoint';

interface TopBarProps {
  hasGeminiKey: boolean;
  aiMode?: AiMode;
  theme: 'light' | 'dark';
  showBriefButton: boolean;
  activePomodoroLabel: string | null;
  canUndo?: boolean;
  onUndo?: () => void;
  onOpenBrief: () => void;
  onOpenPersonal: () => void;
  onOpenSearch: () => void;
  onOpenPalette?: () => void;
  onOpenScan?: () => void;
  onOpenPulse?: () => void;
  onOpenClock: () => void;
  onNewEvent: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export function TopBar({
  hasGeminiKey,
  aiMode,
  theme,
  showBriefButton,
  activePomodoroLabel,
  canUndo,
  onUndo,
  onOpenBrief,
  onOpenPersonal,
  onOpenSearch,
  onOpenPalette,
  onOpenScan,
  onOpenPulse,
  onOpenClock,
  onNewEvent,
  onToggleTheme,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
              <path d="M12 7V12L15.5 14.5" stroke="#D94E28" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <div className="brand-title">Cadence</div>
            <div className="brand-sub">
              <span className="status-dot live" />
              <span>
                {aiMode === 'proxy'
                  ? 'Built-in Calendar · Protected AI Proxy'
                  : hasGeminiKey || aiMode === 'direct'
                    ? 'Built-in Calendar · Gemini AI'
                    : 'Built-in Calendar · Local Engine'}
              </span>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          {canUndo && onUndo && (
            <button
              type="button"
              className="icon-btn"
              onClick={onUndo}
              title="Undo last change (Ctrl+Z)"
            >
              <Undo2 size={14} />
              <span className="hide-xs">Undo</span>
            </button>
          )}

          {onOpenPalette && (
            <button
              type="button"
              data-tour="palette"
              className="icon-btn"
              onClick={onOpenPalette}
              title="Quick Command Palette (Ctrl+K)"
            >
              <Command size={14} />
            </button>
          )}

          <button
            type="button"
            data-tour="search"
            className="icon-btn"
            onClick={onOpenSearch}
            title="Search events & notes"
          >
            <Search size={14} />
            <span className="hide-xs">Search</span>
          </button>

          {onOpenScan && (
            <button
              type="button"
              data-tour="scan"
              className="icon-btn"
              onClick={onOpenScan}
              title="Scan timetable screenshot or invite with AI"
            >
              <Camera size={14} />
              <span className="hide-xs">Scan</span>
            </button>
          )}

          {onOpenPulse && (
            <button
              type="button"
              data-tour="pulse"
              className="icon-btn"
              onClick={onOpenPulse}
              title="Weekly Pulse & Self-Learning Energy Insights"
            >
              <TrendingUp size={14} />
              <span className="hide-xs">Pulse</span>
            </button>
          )}

          <button
            type="button"
            data-tour="personal"
            className="icon-btn"
            onClick={onOpenPersonal}
            title="Personal occasions, birthdays, anniversaries & bills"
          >
            <Heart size={14} />
            <span className="hide-xs">Personal</span>
          </button>

          <button
            type="button"
            data-tour="clock"
            className={`icon-btn ${activePomodoroLabel ? 'accent-outline' : ''}`}
            onClick={onOpenClock}
            title="Clock, Pomodoro & Stopwatch"
          >
            <Timer size={14} />
            {activePomodoroLabel && <span className="mono">{activePomodoroLabel}</span>}
          </button>

          {showBriefButton && (
            <button
              type="button"
              data-tour="brief"
              className="icon-btn"
              onClick={onOpenBrief}
              title="Open Morning Briefing"
            >
              <Sunrise size={14} />
              <span className="hide-xs">Brief</span>
            </button>
          )}

          <button type="button" data-tour="new-btn" className="icon-btn primary" onClick={onNewEvent} title="New event (N)">
            <Plus size={14} />
            <span className="hide-xs">New</span>
          </button>

          <button
            type="button"
            data-tour="theme-btn"
            className="icon-btn"
            onClick={onToggleTheme}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>

          <button type="button" data-tour="settings" className="icon-btn" onClick={onOpenSettings} title="Settings">
            <Settings size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}
