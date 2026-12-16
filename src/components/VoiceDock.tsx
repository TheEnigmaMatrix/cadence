import { ArrowUp, Loader2, Mic, Square, X } from 'lucide-react';
import { FormEvent, ReactNode } from 'react';
import { extractLiveNlpHints } from '../utils/livePreview';

interface VoiceDockProps {
  inputValue: string;
  isListening: boolean;
  micLevel?: number;
  isProcessing: boolean;
  speechSupported: boolean;
  feedbackText: string | null;
  canUndo?: boolean;
  topSlot?: ReactNode;
  onChangeInput: (val: string) => void;
  onToggleListen: () => void;
  onCancelListen?: () => void;
  onSubmitCommand: (text: string) => void;
  onUndo?: () => void;
  onDismissFeedback: () => void;
}

const EXAMPLE_PROMPTS = [
  'I want to do 5 DSA questions today',
  "Tomorrow is Mama's birthday",
  'Tomorrow dentist, pick Misa from school at 3pm, study 2 hours',
  'Flight tomorrow at 6:00 a.m.',
];

export function VoiceDock({
  inputValue,
  isListening,
  micLevel = 0,
  isProcessing,
  speechSupported,
  feedbackText,
  canUndo,
  topSlot,
  onChangeInput,
  onToggleListen,
  onCancelListen,
  onSubmitCommand,
  onUndo,
  onDismissFeedback,
}: VoiceDockProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isProcessing) return;
    onSubmitCommand(inputValue.trim());
  };

  const liveHints = extractLiveNlpHints(inputValue);

  return (
    <div className="voice-dock-wrap">
      {topSlot}
      {liveHints.length > 0 && (
        <div className="live-nlp-strip" aria-label="Detected scheduling details">
          {liveHints.map((h) => (
            <span key={`${h.kind}-${h.label}`} className={`live-nlp-pill kind-${h.kind}`}>
              {h.label}
            </span>
          ))}
        </div>
      )}
      {feedbackText && (
        <div className="voice-feedback-pill" role="status">
          <span style={{ flex: 1 }}>{feedbackText}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {canUndo && onUndo && (
              <button
                type="button"
                className="icon-btn"
                style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
                onClick={onUndo}
              >
                Undo
              </button>
            )}
            <button type="button" className="mini-icon-btn" onClick={onDismissFeedback} aria-label="Dismiss message">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="example-chips">
        {EXAMPLE_PROMPTS.map((example) => (
          <button
            key={example}
            type="button"
            className="example-chip"
            onClick={() => onSubmitCommand(example)}
            disabled={isProcessing}
          >
            “{example}”
          </button>
        ))}
      </div>

      <form className="voice-dock" onSubmit={handleSubmit}>
        <button
          type="button"
          data-tour="mic"
          className={`mic-orb ${isListening ? 'listening' : ''}`}
          onClick={onToggleListen}
          disabled={!speechSupported || isProcessing}
          title={
            !speechSupported
              ? 'Speech recognition unavailable in this browser'
              : isListening
                ? 'Stop recording and run'
                : 'Tap to speak (no time limit — tap again when finished)'
          }
          aria-label={isListening ? 'Stop recording' : 'Start voice input'}
        >
          {isListening ? <Square size={16} fill="currentColor" /> : <Mic size={19} />}
        </button>

        {isListening ? (
          <div className="mic-waveform" aria-label="Recording audio level">
            {[0.45, 0.85, 1, 0.75, 0.5].map((mult, idx) => {
              const h = Math.max(5, Math.round(6 + micLevel * 20 * mult));
              return <span key={idx} className="wave-bar" style={{ height: `${h}px` }} />;
            })}
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', marginLeft: 8 }}>
              Recording… tap ■ when finished
            </span>
          </div>
        ) : (
          <input
            type="text"
            className="command-input"
            value={inputValue}
            onChange={(e) => onChangeInput(e.target.value)}
            placeholder="Speak or type: “5 DSA questions today”, “Gym 8am for 3 weeks”…"
            aria-label="Task voice or text command"
          />
        )}

        {isListening && onCancelListen ? (
          <button type="button" className="icon-btn" onClick={onCancelListen} title="Discard recording">
            <X size={14} />
            <span className="hide-xs">Cancel</span>
          </button>
        ) : (
          <button type="submit" className="send-btn" disabled={!inputValue.trim() || isProcessing}>
            {isProcessing ? <Loader2 size={15} className="spin" /> : <ArrowUp size={15} />}
            <span>{isProcessing ? 'Thinking' : 'Run'}</span>
          </button>
        )}
      </form>
    </div>
  );
}
