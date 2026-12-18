import { CalendarPlus, Check, Copy, Download, MessageCircle, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CustomThemeConfig, TaskItem } from '../types';
import {
  buildInviteText,
  buildWhatsAppShareUrl,
  exportSingleEventIcs,
  renderInviteCardToDataUrl,
} from '../utils/inviteCard';

interface ShareInviteModalProps {
  task: TaskItem | null;
  theme: CustomThemeConfig;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function ShareInviteModal({ task, theme, onNotify, onClose }: ShareInviteModalProps) {
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!task) {
      setCardUrl(null);
      return;
    }
    let cancelled = false;
    renderInviteCardToDataUrl(task, theme)
      .then((url) => {
        if (!cancelled) setCardUrl(url);
      })
      .catch(() => {
        if (!cancelled) setCardUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [task, theme]);

  if (!task) return null;

  const inviteText = buildInviteText(task);
  const waUrl = buildWhatsAppShareUrl(task);

  const handleDownloadPng = () => {
    if (!cardUrl) return;
    const link = document.createElement('a');
    const slug = task.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'invite';
    link.href = cardUrl;
    link.download = `${slug}-invite.png`;
    link.click();
    onNotify(`Downloaded "${task.title}" PNG invite card.`);
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopied(true);
      onNotify('Copied WhatsApp invite text to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Could not access clipboard.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      if (cardUrl) {
        const res = await fetch(cardUrl);
        const blob = await res.blob();
        const file = new File([blob], 'cadence-invite.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: task.title,
            text: inviteText,
            files: [file],
          });
          return;
        }
      }
      await navigator.share({ title: task.title, text: inviteText });
    } catch {
      // user cancelled share sheet
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Share Event Invite">
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Share2 size={16} color="var(--accent)" />
            <h3 className="modal-title">Share WhatsApp Invite Card</h3>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <p className="modal-desc" style={{ marginBottom: 12 }}>
          Theme-matched PNG card + WhatsApp text + <code>.ics</code> calendar file ready to drop in any chat.
        </p>

        {cardUrl && (
          <div
            style={{
              borderRadius: 12,
              overflow: 'hidden',
              border: '1px solid var(--border-hairline)',
              marginBottom: 12,
            }}
          >
            <img
              src={cardUrl}
              alt={`${task.title} shareable invite card`}
              style={{ display: 'block', width: '100%', height: 'auto' }}
            />
          </div>
        )}

        <pre className="invite-text-preview mono">{inviteText}</pre>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="icon-btn primary"
            style={{ textDecoration: 'none' }}
          >
            <MessageCircle size={14} />
            <span>Send on WhatsApp</span>
          </a>

          <button type="button" className="icon-btn" onClick={handleDownloadPng} disabled={!cardUrl}>
            <Download size={14} />
            <span>Save PNG Card</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              exportSingleEventIcs(task);
              onNotify(`Downloaded "${task.title}.ics" calendar invite.`);
            }}
          >
            <CalendarPlus size={14} />
            <span>.ics Invite</span>
          </button>

          <button type="button" className="icon-btn" onClick={handleCopyText}>
            {copied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button type="button" className="icon-btn" onClick={handleNativeShare}>
              <Share2 size={14} />
              <span>Share Sheet</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
