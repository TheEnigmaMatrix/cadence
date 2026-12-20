import { AlarmClock, BatteryCharging, Bell, CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  AndroidAlarmPermissionStatus,
  getAndroidAlarmPermissions,
  openAndroidExactAlarms,
  openAndroidFullScreenDisplay,
  requestAndroidBatteryUnrestricted,
  requestAndroidNotifications,
} from '../services/androidBridge';

interface AndroidPermissionsModalProps {
  open: boolean;
  onClose: () => void;
}

export function AndroidPermissionsModal({ open, onClose }: AndroidPermissionsModalProps) {
  const [status, setStatus] = useState<AndroidAlarmPermissionStatus>(() => getAndroidAlarmPermissions());

  useEffect(() => {
    if (!open) return;
    const refresh = () => setStatus(getAndroidAlarmPermissions());
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const id = window.setInterval(refresh, 900);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(id);
    };
  }, [open]);

  if (!open) return null;

  const allGranted =
    status.notifications && status.exactAlarms && status.batteryUnrestricted && status.fullScreenLock;

  const rows: Array<{
    key: keyof AndroidAlarmPermissionStatus;
    title: string;
    desc: string;
    granted: boolean;
    icon: React.ReactNode;
    onAllow: () => void;
  }> = [
    {
      key: 'notifications',
      title: 'Alarm & Reminder Notifications',
      desc: 'Lets morning alarms and pre-task reminders appear even when closed.',
      granted: status.notifications,
      icon: <Bell size={16} color="var(--accent)" />,
      onAllow: () => {
        requestAndroidNotifications();
        window.setTimeout(() => setStatus(getAndroidAlarmPermissions()), 600);
      },
    },
    {
      key: 'exactAlarms',
      title: 'Exact Alarm Timing',
      desc: 'Rings at the exact minute instead of getting delayed by Android Doze.',
      granted: status.exactAlarms,
      icon: <AlarmClock size={16} color="var(--accent)" />,
      onAllow: () => {
        openAndroidExactAlarms();
      },
    },
    {
      key: 'batteryUnrestricted',
      title: 'Unrestricted Background Battery',
      desc: 'Stops Android from killing your Math Alarm overnight while you sleep.',
      granted: status.batteryUnrestricted,
      icon: <BatteryCharging size={16} color="var(--accent)" />,
      onAllow: () => {
        requestAndroidBatteryUnrestricted();
      },
    },
    {
      key: 'fullScreenLock',
      title: 'Lock-Screen Math Unlock Display',
      desc: 'Pops the Math Challenge screen directly over your lock screen when ringing.',
      granted: status.fullScreenLock,
      icon: <Lock size={16} color="var(--accent)" />,
      onAllow: () => {
        openAndroidFullScreenDisplay();
      },
    },
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Android Alarm Setup">
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <ShieldCheck size={19} color="var(--accent)" />
            <h2 style={{ margin: 0, fontSize: 17 }}>Enable Reliable Math Alarms</h2>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close setup">
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '0 0 14px', lineHeight: 1.45 }}>
          Tap once on each item below so Android never silences or delays your morning alarms. No need to search phone settings manually.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rows.map((row) => (
            <div
              key={row.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '11px 12px',
                borderRadius: 12,
                border: `1px solid ${row.granted ? 'rgba(75, 227, 158, 0.35)' : 'var(--border)'}`,
                background: row.granted ? 'rgba(75, 227, 158, 0.07)' : 'var(--bg-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
                <div style={{ marginTop: 2, flexShrink: 0 }}>{row.icon}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{row.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.35 }}>
                    {row.desc}
                  </div>
                </div>
              </div>

              {row.granted ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: '#22C55E',
                    flexShrink: 0,
                  }}
                >
                  <CheckCircle2 size={14} />
                  <span>Ready</span>
                </span>
              ) : (
                <button
                  type="button"
                  className="icon-btn primary"
                  style={{ flexShrink: 0, padding: '6px 12px', fontSize: 12 }}
                  onClick={row.onAllow}
                >
                  Allow
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 16 }}>
          <button type="button" className="icon-btn" onClick={onClose}>
            {allGranted ? 'Close' : 'Skip for now'}
          </button>
          <button type="button" className="icon-btn primary" onClick={onClose}>
            {allGranted ? 'All Ready — Continue' : 'Continue to Cadence'}
          </button>
        </div>
      </div>
    </div>
  );
}
