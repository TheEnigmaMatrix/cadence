import { format } from 'date-fns';
import { Camera, Check, FileText, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import { parseLocally, parseScheduleImageWithAI } from '../services/aiParser';
import { resizeImageFileToDataUrl } from '../styles/themes';
import { AppSettings, ParsedTaskDraft } from '../types';

interface TimetableScanModalProps {
  open: boolean;
  settings: AppSettings;
  onImportDrafts: (drafts: ParsedTaskDraft[]) => void;
  onClose: () => void;
}

export function TimetableScanModal({
  open,
  settings,
  onImportDrafts,
  onClose,
}: TimetableScanModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Array<ParsedTaskDraft & { _selected: boolean }>>([]);

  if (!open) return null;

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setDrafts([]);
    setScanning(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1400, 0.85);
      setPreviewUrl(dataUrl);
      const extracted = await parseScheduleImageWithAI(dataUrl, settings);
      if (extracted.length === 0) {
        setError('No clear schedule events were detected in this image. Try a sharper crop or paste the text below.');
      } else {
        setDrafts(extracted.map((d) => ({ ...d, _selected: true })));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not scan image.');
    } finally {
      setScanning(false);
      e.target.value = '';
    }
  };

  const handleExtractText = () => {
    const lines = pasteText
      .split(/\r?\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 3);
    if (lines.length === 0) return;

    const extracted: ParsedTaskDraft[] = [];
    for (const line of lines) {
      const parsed = parseLocally(line, [], settings, new Date());
      if (parsed.tasks && parsed.tasks.length > 0) {
        extracted.push(...parsed.tasks);
      }
    }
    setError(extracted.length === 0 ? 'No events parsed from pasted lines.' : '');
    setDrafts(extracted.map((d) => ({ ...d, _selected: true })));
  };

  const selectedDrafts = drafts.filter((d) => d._selected);

  const handleConfirm = () => {
    const clean = selectedDrafts.map(({ _selected: _, ...rest }) => rest);
    onImportDrafts(clean);
    setDrafts([]);
    setPreviewUrl(null);
    setPasteText('');
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Scan Timetable or Invite">
      <div className="modal-card" style={{ maxWidth: 600 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Camera size={16} color="var(--accent)" />
            <h3 className="modal-title">Scan Schedule / Screenshot</h3>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <p className="modal-desc" style={{ marginBottom: 12 }}>
          Upload a college timetable, flight ticket, wedding invite, or messy sticky-note photo—Cadence AI extracts every slot for review.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleImagePick}
        />

        <div className="scan-upload-row">
          <button
            type="button"
            className="icon-btn primary"
            disabled={scanning}
            onClick={() => fileRef.current?.click()}
          >
            {scanning ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
            <span>{scanning ? 'Reading schedule with AI...' : 'Choose Schedule Photo'}</span>
          </button>
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Uploaded schedule preview"
              style={{
                width: 48,
                height: 36,
                objectFit: 'cover',
                borderRadius: 6,
                border: '1px solid var(--border-hairline)',
              }}
            />
          )}
        </div>

        <div className="field-group" style={{ marginTop: 12 }}>
          <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <FileText size={12} />
            <span>Or paste schedule lines (works offline)</span>
          </label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <textarea
              rows={2}
              className="text-input"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'DSA Lecture Monday 9 am\nPhysics Lab Wednesday 2 pm\nDentist Friday 4:30 pm'}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={handleExtractText}
              disabled={!pasteText.trim()}
            >
              <Sparkles size={13} />
              <span>Parse</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="inline-error" style={{ marginTop: 10 }}>
            {error}
          </div>
        )}

        {drafts.length > 0 && (
          <div className="scan-results-box">
            <div className="scan-results-head">
              <span>Extracted {drafts.length} item{drafts.length === 1 ? '' : 's'}</span>
              <span className="mono">{selectedDrafts.length} selected</span>
            </div>
            <div className="triage-list" style={{ maxHeight: 220, overflowY: 'auto' }}>
              {drafts.map((d, idx) => (
                <div
                  key={`${d.title}-${idx}`}
                  className={`triage-item ${d._selected ? '' : 'dimmed'}`}
                  onClick={() =>
                    setDrafts((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, _selected: !item._selected } : item))
                    )
                  }
                  style={{ cursor: 'pointer' }}
                >
                  <span className={`task-check ${d._selected ? 'done' : ''}`}>
                    {d._selected && <Check size={12} />}
                  </span>
                  <div className="triage-main">
                    <div className="triage-title">
                      <span>{d.emoji || '📌'}</span>
                      <span>{d.title}</span>
                    </div>
                    <div className="triage-meta mono">
                      {format(new Date(d.startIso), 'EEE, MMM d · HH:mm')} –{' '}
                      {format(new Date(d.endIso), 'HH:mm')}
                      {d.recurrenceLabel ? ` · ${d.recurrenceLabel}` : ''}
                      {d.location ? ` · ${d.location}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="modal-actions" style={{ marginTop: 14 }}>
          <button type="button" className="icon-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="icon-btn primary"
            disabled={selectedDrafts.length === 0}
            onClick={handleConfirm}
          >
            Add {selectedDrafts.length} Event{selectedDrafts.length === 1 ? '' : 's'} to Cadence
          </button>
        </div>
      </div>
    </div>
  );
}
