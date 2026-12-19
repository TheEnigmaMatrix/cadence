import {
  Camera,
  Command,
  Heart,
  LayoutGrid,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Sunrise,
  Timer,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react';
import { useState } from 'react';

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
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  const runMobileTool = (action?: () => void) => {
    setMobileToolsOpen(false);
    action?.();
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand" title="Cadence">
            <div className="brand-mark" aria-label="Cadence">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="4.5" width="18" height="16.5" rx="4" stroke="currentColor" strokeWidth="1.9" />
                <path d="M8 2.8V5.8M16 2.8V5.8M3 9.2H21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                <path d="M8 14.2V16.8" stroke="#FF6B42" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M12 12.2V16.8" stroke="#FF6B42" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M16 13.5V16.8" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
              </svg>
            </div>
            <div className="brand-text">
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
                className="icon-btn desktop-only-action"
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
                className="icon-btn desktop-only-action"
                onClick={onOpenPalette}
                title="Quick Command Palette (Ctrl+K)"
              >
                <Command size={14} />
              </button>
            )}

            <button
              type="button"
              data-tour="search"
              className="icon-btn desktop-only-action"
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
                className="icon-btn desktop-only-action"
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
                className="icon-btn desktop-only-action"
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
              className="icon-btn desktop-only-action"
              onClick={onOpenPersonal}
              title="Personal occasions, birthdays, anniversaries & bills"
            >
              <Heart size={14} />
              <span className="hide-xs">Personal</span>
            </button>

            <button
              type="button"
              data-tour="clock"
              className={`icon-btn desktop-only-action ${activePomodoroLabel ? 'accent-outline' : ''}`}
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
                className="icon-btn desktop-only-action"
                onClick={onOpenBrief}
                title="Open Morning Briefing"
              >
                <Sunrise size={14} />
                <span className="hide-xs">Brief</span>
              </button>
            )}

            <button type="button" data-tour="new-btn" className="icon-btn primary" onClick={onNewEvent} title="New event (N)">
              <Plus size={15} />
              <span>New</span>
            </button>

            <button
              type="button"
              data-tour="tools-btn"
              className={`icon-btn mobile-only-action ${activePomodoroLabel ? 'accent-outline' : ''}`}
              onClick={() => setMobileToolsOpen(true)}
              aria-label="Open tools menu"
              title="Tools & views"
            >
              <LayoutGrid size={16} />
              {activePomodoroLabel && <span className="mono" style={{ fontSize: 11 }}>{activePomodoroLabel}</span>}
            </button>

            <button
              type="button"
              data-tour="theme-btn"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button
              type="button"
              data-tour="settings"
              className="icon-btn"
              onClick={onOpenSettings}
              aria-label="Settings"
              title="Settings"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>
      </header>

      {mobileToolsOpen && (
        <div className="modal-backdrop mobile-sheet-backdrop" onClick={() => setMobileToolsOpen(false)}>
          <div
            className="mobile-tools-sheet"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Tools menu"
          >
            <div className="mobile-sheet-handle" aria-hidden="true" />
            <div className="mobile-sheet-header">
              <div>
                <div className="mobile-sheet-title">Tools &amp; Shortcuts</div>
                <div className="mobile-sheet-sub">
                  {aiMode === 'proxy'
                    ? 'Protected AI Proxy active'
                    : hasGeminiKey || aiMode === 'direct'
                      ? 'Gemini AI connected'
                      : 'Local offline engine'}
                </div>
              </div>
              <button
                type="button"
                className="mini-icon-btn"
                onClick={() => setMobileToolsOpen(false)}
                aria-label="Close tools menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mobile-tools-grid">
              <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenClock)}>
                <span className="mobile-tool-icon"><Timer size={18} /></span>
                <span className="mobile-tool-label">
                  {activePomodoroLabel ? `Focus (${activePomodoroLabel})` : 'Clock & Focus'}
                </span>
              </button>

              {showBriefButton && (
                <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenBrief)}>
                  <span className="mobile-tool-icon"><Sunrise size={18} /></span>
                  <span className="mobile-tool-label">Morning Brief</span>
                </button>
              )}

              <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenPersonal)}>
                <span className="mobile-tool-icon"><Heart size={18} /></span>
                <span className="mobile-tool-label">Personal</span>
              </button>

              <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenSearch)}>
                <span className="mobile-tool-icon"><Search size={18} /></span>
                <span className="mobile-tool-label">Search</span>
              </button>

              {onOpenScan && (
                <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenScan)}>
                  <span className="mobile-tool-icon"><Camera size={18} /></span>
                  <span className="mobile-tool-label">Scan Schedule</span>
                </button>
              )}

              {onOpenPulse && (
                <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenPulse)}>
                  <span className="mobile-tool-icon"><TrendingUp size={18} /></span>
                  <span className="mobile-tool-label">Weekly Pulse</span>
                </button>
              )}

              {onOpenPalette && (
                <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onOpenPalette)}>
                  <span className="mobile-tool-icon"><Command size={18} /></span>
                  <span className="mobile-tool-label">Commands</span>
                </button>
              )}

              {canUndo && onUndo && (
                <button type="button" className="mobile-tool-tile" onClick={() => runMobileTool(onUndo)}>
                  <span className="mobile-tool-icon"><Undo2 size={18} /></span>
                  <span className="mobile-tool-label">Undo Last</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
