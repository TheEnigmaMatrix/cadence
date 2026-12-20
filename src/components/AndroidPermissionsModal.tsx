import {
  AlarmClock,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { playAlarmBurst, requestNotificationPermission, unlockAlarmAudio } from '../services/alarms';
import {
  AndroidAlarmPermissionStatus,
  detectClientPlatform,
  getAndroidAlarmPermissions,
  openAndroidExactAlarms,
  openAndroidFullScreenDisplay,
  refreshIosNativePermissions,
  requestAndroidBatteryUnrestricted,
  requestAndroidNotifications,
  requestIosNativeNotifications,
} from '../services/androidBridge';

interface AndroidPermissionsModalProps {
  open: boolean;
  onClose: () => void;
}

const AUDIO_UNLOCKED_KEY = 'cadence.audioUnlocked.v1';

export function AndroidPermissionsModal({ open, onClose }: AndroidPermissionsModalProps) {
  const platform = detectClientPlatform();
  const isAndroid = platform === 'android_native';
  const isIosNative = platform === 'ios_native';
  const isIosSafari = platform === 'ios_safari';
  const isIos = isIosNative || platform === 'ios_pwa' || isIosSafari;
  const isDesktop = platform === 'desktop_mac' || platform === 'desktop_win' || platform === 'desktop_linux';

  const [androidStatus, setAndroidStatus] = useState<AndroidAlarmPermissionStatus>(() =>
    getAndroidAlarmPermissions()
  );
  const [webNotifGranted, setWebNotifGranted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (isIosNative) return Boolean(window.__cadenceIosPermsGranted);
    return 'Notification' in window && Notification.permission === 'granted';
  });
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(AUDIO_UNLOCKED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [iosHomeConfirmed, setIosHomeConfirmed] = useState<boolean>(platform === 'ios_pwa' || isIosNative);

  useEffect(() => {
    if (!open) return;

    window.__onCadenceIosPerms = (granted: boolean) => {
      window.__cadenceIosPermsGranted = granted;
      setWebNotifGranted(granted);
    };

    const refresh = () => {
      if (isAndroid) {
        setAndroidStatus(getAndroidAlarmPermissions());
      } else if (isIosNative) {
        refreshIosNativePermissions();
      } else if ('Notification' in window) {
        setWebNotifGranted(Notification.permission === 'granted');
      }
    };

    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const id = window.setInterval(refresh, 900);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(id);
    };
  }, [open, isAndroid, isIosNative]);

  if (!open) return null;

  const handleGrantWebOrIosNotifications = async () => {
    if (isIosNative) {
      requestIosNativeNotifications();
      return;
    }
    const res = await requestNotificationPermission();
    setWebNotifGranted(res === 'granted');
  };

  const handleUnlockAndTestAudio = async () => {
    await unlockAlarmAudio();
    playAlarmBurst('chime', false);
    try {
      localStorage.setItem(AUDIO_UNLOCKED_KEY, '1');
    } catch {
      // ignore
    }
    setAudioUnlocked(true);
  };

  type SetupRow = {
    key: string;
    title: string;
    desc: string;
    granted: boolean;
    icon: React.ReactNode;
    actionLabel?: string;
    onAllow: () => void;
  };

  const rows: SetupRow[] = isAndroid
    ? [
        {
          key: 'notifications',
          title: 'Alarm & Reminder Notifications',
          desc: 'Lets morning alarms and pre-task reminders appear even when closed.',
          granted: androidStatus.notifications,
          icon: <Bell size={16} color="var(--accent)" />,
          onAllow: () => {
            requestAndroidNotifications();
            window.setTimeout(() => setAndroidStatus(getAndroidAlarmPermissions()), 600);
          },
        },
        {
          key: 'exactAlarms',
          title: 'Exact Alarm Timing',
          desc: 'Rings at the exact minute instead of getting delayed by Android Doze.',
          granted: androidStatus.exactAlarms,
          icon: <AlarmClock size={16} color="var(--accent)" />,
          onAllow: () => openAndroidExactAlarms(),
        },
        {
          key: 'batteryUnrestricted',
          title: 'Unrestricted Background Battery',
          desc: 'Stops Android from killing your Math Alarm overnight while you sleep.',
          granted: androidStatus.batteryUnrestricted,
          icon: <BatteryCharging size={16} color="var(--accent)" />,
          onAllow: () => requestAndroidBatteryUnrestricted(),
        },
        {
          key: 'fullScreenLock',
          title: 'Lock-Screen Math Unlock Display',
          desc: 'Pops the Math Challenge screen directly over your lock screen when ringing.',
          granted: androidStatus.fullScreenLock,
          icon: <Lock size={16} color="var(--accent)" />,
          onAllow: () => openAndroidFullScreenDisplay(),
        },
      ]
    : [
        {
          key: 'notifications',
          title: isIos ? 'iPhone Alarm & Task Alerts' : 'System Alarm Notifications',
          desc: isIosSafari
            ? 'On iPhone Safari, notifications activate once you add Cadence to your Home Screen (see below).'
            : 'Lets morning alarms, pre-task nudges, and Pomodoro alerts notify you cleanly.',
          granted: webNotifGranted,
          icon: <Bell size={16} color="var(--accent)" />,
          actionLabel: isIosSafari && !('Notification' in window) ? 'Got It' : 'Allow',
          onAllow: () => {
            if (isIosSafari && !('Notification' in window)) {
              setWebNotifGranted(true);
            } else {
              void handleGrantWebOrIosNotifications();
            }
          },
        },
        {
          key: 'audio',
          title: 'Unlock Loud Alarm & Chime Sound',
          desc: 'Unlocks your device sound engine so Math Alarms play loudly without muting silently.',
          granted: audioUnlocked,
          icon: <Volume2 size={16} color="var(--accent)" />,
          actionLabel: 'Unlock & Test',
          onAllow: () => {
            void handleUnlockAndTestAudio();
          },
        },
        ...(isIosSafari
          ? [
              {
                key: 'ios_pwa',
                title: 'Add to iPhone Home Screen',
                desc: 'Tap Safari Share (square with ↑) → "Add to Home Screen" for full-screen mode & alerts.',
                granted: iosHomeConfirmed,
                icon: <Smartphone size={16} color="var(--accent)" />,
                actionLabel: 'Done',
                onAllow: () => setIosHomeConfirmed(true),
              },
            ]
          : []),
        ...(isDesktop
          ? [
              {
                key: 'desktop_tray',
                title:
                  platform === 'desktop_mac'
                    ? 'Menu Bar Keep-Alive & Auto-Wake'
                    : 'System Tray Keep-Alive & Auto-Wake',
                desc: 'Closing the window keeps Cadence armed in your tray and pops it to front when a Math Alarm rings.',
                granted: true,
                icon: <AlarmClock size={16} color="var(--accent)" />,
                onAllow: () => {},
              },
            ]
          : []),
      ];

  const allGranted = rows.every((r) => r.granted);

  const heading = isAndroid
    ? 'Enable Reliable Math Alarms'
    : isIos
      ? 'Set Up Cadence on iPhone & iPad'
      : isDesktop
        ? 'Enable Desktop Alarms & Alerts'
        : 'Enable Browser Alarms & Alerts';

  const subtitle = isAndroid
    ? 'Tap once on each item below so Android never silences or delays your morning alarms. No need to search phone settings manually.'
    : isIos
      ? 'Enable alerts and unlock your iPhone audio engine in two quick taps so reminders and Math Alarms ring loudly.'
      : isDesktop
        ? 'Allow desktop notifications and unlock sound so Hard Math Alarms wake you and bring Cadence to the front automatically.'
        : 'Allow browser notifications and unlock sound so your scheduled tasks and Math Alarms ring right on time.';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Alarm & Notification Setup">
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <ShieldCheck size={19} color="var(--accent)" />
            <h2 style={{ margin: 0, fontSize: 17 }}>{heading}</h2>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close setup">
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '0 0 14px', lineHeight: 1.45 }}>
          {subtitle}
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
                  {row.actionLabel || 'Allow'}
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
