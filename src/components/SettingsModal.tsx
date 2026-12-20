import {
  Bell,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Moon,
  Palette,
  QrCode,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { getUpcomingAlarmSummary, playAlarmBurst, requestNotificationPermission } from '../services/alarms';
import { getAiMode } from '../services/aiEndpoint';
import { isNativeAndroidRuntime, openAndroidAlarmSettings } from '../services/androidBridge';
import {
  CATEGORY_COLOR_PALETTES,
  isColorDark,
  resizeWallpaperToDataUrl,
  resolveThemeConfig,
  THEME_PRESETS,
} from '../styles/themes';
import {
  AlarmTone,
  AppSettings,
  CalendarViewMode,
  CategoryColors,
  CustomThemeConfig,
  RoutineProfile,
  TaskItem,
  ThemeEffect,
  ThemePresetId,
} from '../types';
import { encodeSyncFragment, fetchLanInfo, generateQrDataUrl } from '../utils/sync';
import { AutoSnapshotEntry, CadenceVault, parseAndValidateVaultJson } from '../utils/vault';

type SettingsTab = 'general' | 'appearance' | 'routine' | 'features' | 'alarms' | 'data';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  tasks: TaskItem[];
  canInstallPwa: boolean;
  lanSyncActive: boolean;
  autoSnapshots?: AutoSnapshotEntry[];
  onInstallPwa: () => void;
  onReplayTour: () => void;
  onUpdate: (next: AppSettings) => void;
  onImportIcs: (icsText: string) => void;
  onExportIcs: () => void;
  onExportVault?: () => void;
  onRestoreVault?: (vault: CadenceVault) => void;
  onCreateSnapshotNow?: () => void;
  onWipeAllData?: () => void;
  onOpenAndroidPerms?: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof SlidersHorizontal }> = [
  { id: 'general', label: 'General & AI', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'routine', label: 'My Routine', icon: Clock },
  { id: 'features', label: 'Smart Features', icon: Sparkles },
  { id: 'alarms', label: 'Alarms & Sound', icon: Bell },
  { id: 'data', label: 'Sync & Backup', icon: Database },
];

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="setting-row-card">
      <div style={{ flex: 1, paddingRight: 12 }}>
        <div className="toggle-title">{title}</div>
        <div className="toggle-desc">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch-pill ${checked ? 'on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}

export function SettingsModal({
  open,
  settings,
  tasks,
  canInstallPwa,
  lanSyncActive,
  autoSnapshots = [],
  onInstallPwa,
  onReplayTour,
  onUpdate,
  onImportIcs,
  onExportIcs,
  onExportVault,
  onRestoreVault,
  onCreateSnapshotNow,
  onWipeAllData,
  onOpenAndroidPerms,
  onNotify,
  onClose,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [showKey, setShowKey] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [qrMode, setQrMode] = useState<'lan' | 'snapshot'>('lan');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [syncUrlText, setSyncUrlText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const vaultInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || activeTab !== 'data') return;
    let cancelled = false;

    (async () => {
      const urls = await fetchLanInfo();
      if (cancelled) return;
      setLanUrls(urls);

      const base = urls[0] || window.location.origin;
      let targetUrl = base;
      if (qrMode === 'snapshot') {
        const frag = await encodeSyncFragment(tasks);
        targetUrl = `${base}/#sync=${frag}`;
      }
      if (cancelled) return;
      setSyncUrlText(targetUrl);
      try {
        const dataUrl = await generateQrDataUrl(targetUrl);
        if (!cancelled) setQrDataUrl(dataUrl);
      } catch {
        if (!cancelled) setQrDataUrl('');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, activeTab, qrMode, tasks]);

  if (!open) return null;

  const setField = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onUpdate({ ...settings, [key]: value });
  };

  const setRoutine = <K extends keyof RoutineProfile>(key: K, value: RoutineProfile[K]) => {
    onUpdate({
      ...settings,
      routineProfile: {
        ...settings.routineProfile,
        [key]: value,
      },
    });
  };

  const activeAppearanceMode: 'light' | 'dark' = isColorDark(settings.customTheme.canvas) ? 'dark' : 'light';

  const selectThemePreset = (presetId: ThemePresetId, modeOverride?: 'light' | 'dark') => {
    const found = THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    const mode = modeOverride ?? activeAppearanceMode;
    const nextConfig = resolveThemeConfig(found.id, mode);
    onUpdate({
      ...settings,
      themePreset: found.id,
      theme: mode,
      customTheme: {
        ...nextConfig,
        backgroundImage: settings.customTheme.backgroundImage,
        backgroundBlur: settings.customTheme.backgroundBlur,
        backgroundDim: settings.customTheme.backgroundDim,
      },
    });
  };

  const handleWallpaperUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeWallpaperToDataUrl(file);
      onUpdate({
        ...settings,
        customTheme: {
          ...settings.customTheme,
          backgroundImage: dataUrl,
          backgroundBlur: settings.customTheme.backgroundBlur ?? 2,
          backgroundDim: settings.customTheme.backgroundDim ?? 25,
        },
      });
      onNotify('Custom background wallpaper applied.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load image.');
    }
    e.target.value = '';
  };

  const updateCustomColor = <K extends keyof CustomThemeConfig>(key: K, value: CustomThemeConfig[K]) => {
    onUpdate({
      ...settings,
      customTheme: {
        ...settings.customTheme,
        [key]: value,
      },
    });
  };

  const updateCategoryColor = <K extends keyof CategoryColors>(key: K, value: string) => {
    onUpdate({
      ...settings,
      categoryColors: {
        ...settings.categoryColors,
        [key]: value,
      },
    });
  };

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifStatus(res);
    if (res === 'granted') {
      playAlarmBurst(settings.alarmTone);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportIcs(text);
    e.target.value = '';
  };

  const handleVaultFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onRestoreVault) return;
    try {
      const text = await file.text();
      const vault = parseAndValidateVaultJson(text);
      onRestoreVault(vault);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid Cadence vault backup file.');
    }
    e.target.value = '';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="settings-shell"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
      >
        {/* Sidebar Rail */}
        <nav className="settings-sidebar" aria-label="Settings categories">
          <div className="settings-sidebar-title">Settings</div>
          <div className="settings-nav-list">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`settings-nav-item ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Main Content Pane */}
        <div className="settings-content">
          <div className="settings-pane-header">
            <div>
              <h2 className="settings-pane-title">{TABS.find((t) => t.id === activeTab)?.label}</h2>
              <div className="settings-pane-sub">
                {activeTab === 'general' && 'Core workspace preferences and Gemini AI connection.'}
                {activeTab === 'appearance' && 'Pick a curated theme or customize every color, corner radius, and font mood.'}
                {activeTab === 'routine' && 'Your daily schedule & peak energy hours—saved once and used by AI automatically.'}
                {activeTab === 'features' && 'Turn any intelligent assistant capability on or off for full manual control.'}
                {activeTab === 'alarms' && 'Configure pre-deadline reminders, sound tones, and system notifications.'}
                {activeTab === 'data' && 'Bring in calendars from Google/Apple or download a local backup anytime.'}
              </div>
            </div>
            <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Close settings">
              <X size={18} />
            </button>
          </div>

          <div className="settings-pane-body">
            {activeTab === 'general' && (
              <div className="settings-stack">
                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Default Calendar View</div>
                    <div className="toggle-desc">Choose which view opens when you launch Cadence.</div>
                  </div>
                  <select
                    className="select-input setting-select"
                    value={settings.defaultCalendarView}
                    onChange={(e) => setField('defaultCalendarView', e.target.value as CalendarViewMode)}
                  >
                    <option value="month">Month</option>
                    <option value="week">Week</option>
                    <option value="day">Day</option>
                  </select>
                </div>

                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Holiday &amp; Common-Sense Region</div>
                    <div className="toggle-desc">Used to infer local dates like Independence Day (Aug 15 vs Jul 4).</div>
                  </div>
                  <select
                    className="select-input setting-select"
                    value={settings.country}
                    onChange={(e) => setField('country', e.target.value as AppSettings['country'])}
                  >
                    <option value="IN">India (Aug 15)</option>
                    <option value="US">United States (Jul 4)</option>
                    <option value="GLOBAL">Global</option>
                  </select>
                </div>

                <ToggleRow
                  title="Spoken Voice Confirmation"
                  description="Speak a concise confirmation aloud after scheduling or completing tasks."
                  checked={settings.voiceConfirmation}
                  onChange={(v) => setField('voiceConfirmation', v)}
                />

                {(() => {
                  const aiMode = getAiMode(settings.geminiApiKey);
                  return (
                    <div className="setting-block-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label className="field-label" htmlFor="gemini-key" style={{ margin: 0 }}>
                          {aiMode === 'proxy' ? 'Personal Gemini Key Override (Optional)' : 'Gemini API Key'}
                        </label>
                        <span className={`meta-chip ${aiMode !== 'local' ? 'deadline' : ''}`}>
                          {aiMode === 'proxy'
                            ? 'Protected Proxy Active'
                            : aiMode === 'direct'
                              ? 'Connected (Personal Key)'
                              : 'Local Engine Only'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          id="gemini-key"
                          type={showKey ? 'text' : 'password'}
                          className="text-input mono"
                          value={settings.geminiApiKey}
                          onChange={(e) => setField('geminiApiKey', e.target.value)}
                          placeholder={aiMode === 'proxy' ? 'Optional personal override...' : 'AIza... or AQ...'}
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => setShowKey((s) => !s)}
                          title={showKey ? 'Hide key' : 'Show key'}
                        >
                          {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                      <div className="field-hint" style={{ marginTop: 6 }}>
                        {aiMode === 'proxy'
                          ? 'Routed safely through your rate-limited Cloudflare AI proxy — zero API key stored inside the app.'
                          : 'Powers voice transcription and smart reasoning. Stored locally on your device.'}
                      </div>
                    </div>
                  );
                })()}
                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Interactive App Guide</div>
                    <div className="toggle-desc">Replay the visual walkthrough pointing out key controls.</div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      onClose();
                      onReplayTour();
                    }}
                  >
                    <Sparkles size={13} />
                    <span>Replay Tour</span>
                  </button>
                </div>

                <div className="setting-block-card">
                  <div className="toggle-title" style={{ marginBottom: 6 }}>
                    Keyboard Shortcuts
                  </div>
                  <div className="shortcut-cheat-grid mono">
                    <span><b>N</b> New event</span>
                    <span><b>T</b> Jump to Today</span>
                    <span><b>M / W / D</b> Month / Week / Day</span>
                    <span><b>Ctrl+K</b> Search</span>
                    <span><b>Ctrl+Z</b> Undo</span>
                    <span><b>Esc</b> Close modal</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="settings-stack">
                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Color Mode</div>
                    <div className="toggle-desc">
                      Switch every curated theme between crisp Light Mode and Dark Mode.
                    </div>
                  </div>
                  <div className="segmented">
                    <button
                      type="button"
                      className={activeAppearanceMode === 'dark' ? 'active' : ''}
                      onClick={() => selectThemePreset(settings.themePreset, 'dark')}
                    >
                      <Moon size={13} />
                      <span>Dark</span>
                    </button>
                    <button
                      type="button"
                      className={activeAppearanceMode === 'light' ? 'active' : ''}
                      onClick={() => selectThemePreset(settings.themePreset, 'light')}
                    >
                      <Sun size={13} />
                      <span>Light</span>
                    </button>
                  </div>
                </div>

                <div className="setting-block-card">
                  <div className="toggle-title" style={{ marginBottom: 10 }}>
                    Curated Themes ({activeAppearanceMode === 'dark' ? 'Dark' : 'Light'} Mode)
                  </div>
                  <div className="theme-swatch-grid">
                    {THEME_PRESETS.map((preset) => {
                      const active = settings.themePreset === preset.id;
                      const preview = activeAppearanceMode === 'dark' ? preset.darkConfig : preset.lightConfig;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className={`theme-swatch-card ${active ? 'active' : ''}`}
                          onClick={() => selectThemePreset(preset.id, activeAppearanceMode)}
                        >
                          <div
                            className="theme-swatch-preview"
                            style={{ background: preview.canvas, borderColor: preview.accent }}
                          >
                            <span
                              className="theme-preview-surface"
                              style={{ background: preview.surface }}
                            />
                            <span
                              className="theme-preview-dot"
                              style={{ background: preview.accent }}
                            />
                          </div>
                          <div className="theme-swatch-name">{preset.name}</div>
                          <div className="theme-swatch-tag">{preset.tagline}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="setting-block-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div>
                      <div className="toggle-title">Custom Color Studio</div>
                      <div className="toggle-desc">
                        Customize colors inside the active theme ({THEME_PRESETS.find((p) => p.id === settings.themePreset)?.name || 'Custom'})
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => selectThemePreset('warm-paper')}
                      title="Reset to Warm Vintage"
                    >
                      <RotateCcw size={13} />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="color-picker-grid">
                    {[
                      { key: 'canvas' as const, label: 'Main Background' },
                      { key: 'surface' as const, label: 'Cards & Modals' },
                      { key: 'accent' as const, label: 'Accent Color' },
                      { key: 'text' as const, label: 'Text Ink' },
                    ].map((item) => (
                      <label key={item.key} className="color-picker-chip">
                        <input
                          type="color"
                          value={settings.customTheme[item.key]}
                          onChange={(e) => updateCustomColor(item.key, e.target.value)}
                          className="native-color-input"
                        />
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>{item.label}</div>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {settings.customTheme[item.key].toUpperCase()}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="modal-grid-3">
                  <div className="setting-block-card" style={{ padding: 11 }}>
                    <label className="field-label" htmlFor="theme-effect">
                      Atmosphere
                    </label>
                    <select
                      id="theme-effect"
                      className="select-input"
                      value={settings.customTheme.effect}
                      onChange={(e) => updateCustomColor('effect', e.target.value as ThemeEffect)}
                    >
                      <option value="none">Clean (None)</option>
                      <option value="hearts">Floating Hearts ♥</option>
                      <option value="snowflakes">Falling Snowflakes ❄</option>
                      <option value="stars">Twinkling Stars ✦</option>
                      <option value="leaves">Drifting Petals ✿</option>
                      <option value="blossoms">Anime Blossoms 🌸</option>
                      <option value="blocks">Pixel Blocks ▪</option>
                    </select>
                  </div>

                  <div className="setting-block-card" style={{ padding: 11 }}>
                    <label className="field-label" htmlFor="theme-radius">
                      Corners
                    </label>
                    <select
                      id="theme-radius"
                      className="select-input"
                      value={settings.customTheme.radius}
                      onChange={(e) =>
                        updateCustomColor('radius', e.target.value as CustomThemeConfig['radius'])
                      }
                    >
                      <option value="sharp">Crisp</option>
                      <option value="balanced">Balanced</option>
                      <option value="soft">Soft &amp; Cute</option>
                    </select>
                  </div>

                  <div className="setting-block-card" style={{ padding: 11 }}>
                    <label className="field-label" htmlFor="theme-font">
                      Typography
                    </label>
                    <select
                      id="theme-font"
                      className="select-input"
                      value={settings.customTheme.fontStyle}
                      onChange={(e) =>
                        updateCustomColor('fontStyle', e.target.value as CustomThemeConfig['fontStyle'])
                      }
                    >
                      <option value="editorial">Editorial Serif</option>
                      <option value="clean">Modern Sans</option>
                    </select>
                  </div>
                </div>

                <div className="setting-block-card">
                  <input
                    ref={wallpaperInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleWallpaperUpload}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div className="toggle-title">Custom Background Photo (Gallery)</div>
                      <div className="toggle-desc">
                        Pick any image from your phone gallery or computer as your calendar background.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {settings.customTheme.backgroundImage && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => updateCustomColor('backgroundImage', undefined)}
                        >
                          Remove
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn primary"
                        onClick={() => wallpaperInputRef.current?.click()}
                      >
                        <ImageIcon size={14} />
                        <span>{settings.customTheme.backgroundImage ? 'Change Photo' : 'Choose Image'}</span>
                      </button>
                    </div>
                  </div>

                  {settings.customTheme.backgroundImage && (
                    <div className="modal-grid-wallpaper">
                      <img
                        src={settings.customTheme.backgroundImage}
                        alt="Selected wallpaper preview"
                        style={{
                          width: 76,
                          height: 48,
                          objectFit: 'cover',
                          borderRadius: 6,
                          border: '1px solid var(--border-strong)',
                        }}
                      />
                      <div>
                        <div className="field-label">Blur ({settings.customTheme.backgroundBlur ?? 2}px)</div>
                        <input
                          type="range"
                          min={0}
                          max={18}
                          value={settings.customTheme.backgroundBlur ?? 2}
                          onChange={(e) => updateCustomColor('backgroundBlur', Number(e.target.value))}
                          style={{ width: '100%', accentColor: 'var(--accent)' }}
                        />
                      </div>
                      <div>
                        <div className="field-label">Darken Tint ({settings.customTheme.backgroundDim ?? 25}%)</div>
                        <input
                          type="range"
                          min={0}
                          max={75}
                          value={settings.customTheme.backgroundDim ?? 25}
                          onChange={(e) => updateCustomColor('backgroundDim', Number(e.target.value))}
                          style={{ width: '100%', accentColor: 'var(--accent)' }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="setting-block-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    <div>
                      <div className="toggle-title">Task Color Scheme (By Type)</div>
                      <div className="toggle-desc">
                        Assign your own colors for Urgent/Wake-up, Focus, Routines, and Personal tasks.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {CATEGORY_COLOR_PALETTES.map((pal) => (
                        <button
                          key={pal.name}
                          type="button"
                          className="icon-btn"
                          style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                          onClick={() => onUpdate({ ...settings, categoryColors: { ...pal.colors } })}
                        >
                          {pal.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="color-picker-grid">
                    {[
                      { key: 'deadline' as const, label: 'Urgent / Deadlines / Wake-up' },
                      { key: 'focus' as const, label: 'Deep Focus / Study' },
                      { key: 'routine' as const, label: 'Routines / Gym / Habits' },
                      { key: 'personal' as const, label: 'Personal / Errands' },
                    ].map((cat) => (
                      <label key={cat.key} className="color-picker-chip">
                        <input
                          type="color"
                          value={settings.categoryColors[cat.key]}
                          onChange={(e) => updateCategoryColor(cat.key, e.target.value)}
                          className="native-color-input"
                        />
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>{cat.label}</div>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {settings.categoryColors[cat.key].toUpperCase()}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'routine' && (
              <div className="settings-stack">
                <div className="setting-block-card">
                  <div className="toggle-title" style={{ marginBottom: 10 }}>
                    Daily Anchor Hours
                  </div>
                  <div className="modal-grid-2">
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="wake-time">
                        Wake up
                      </label>
                      <input
                        id="wake-time"
                        type="time"
                        className="text-input mono"
                        value={settings.routineProfile.wakeTime}
                        onChange={(e) => setRoutine('wakeTime', e.target.value)}
                      />
                    </div>
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="sleep-time">
                        Sleep / Wind down
                      </label>
                      <input
                        id="sleep-time"
                        type="time"
                        className="text-input mono"
                        value={settings.routineProfile.sleepTime}
                        onChange={(e) => setRoutine('sleepTime', e.target.value)}
                      />
                    </div>
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="work-start">
                        Work / Classes start
                      </label>
                      <input
                        id="work-start"
                        type="time"
                        className="text-input mono"
                        value={settings.routineProfile.workStartTime}
                        onChange={(e) => setRoutine('workStartTime', e.target.value)}
                      />
                    </div>
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="work-end">
                        Work / Classes end
                      </label>
                      <input
                        id="work-end"
                        type="time"
                        className="text-input mono"
                        value={settings.routineProfile.workEndTime}
                        onChange={(e) => setRoutine('workEndTime', e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="setting-block-card">
                  <div className="toggle-title">Peak Energy Window</div>
                  <div className="toggle-desc" style={{ marginBottom: 10 }}>
                    Heavy tasks like studying or deep work are automatically slotted here when no time is specified.
                  </div>
                  <div className="modal-grid-2">
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="peak-start">
                        From
                      </label>
                      <select
                        id="peak-start"
                        className="select-input mono"
                        value={settings.routineProfile.peakStartHour}
                        onChange={(e) => setRoutine('peakStartHour', Number(e.target.value))}
                      >
                        {Array.from({ length: 18 }, (_, i) => i + 5).map((h) => (
                          <option key={h} value={h}>
                            {String(h).padStart(2, '0')}:00
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="peak-end">
                        Until
                      </label>
                      <select
                        id="peak-end"
                        className="select-input mono"
                        value={settings.routineProfile.peakEndHour}
                        onChange={(e) => setRoutine('peakEndHour', Number(e.target.value))}
                      >
                        {Array.from({ length: 18 }, (_, i) => i + 6).map((h) => (
                          <option key={h} value={h}>
                            {String(h).padStart(2, '0')}:00
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="setting-block-card">
                  <label className="field-label" htmlFor="routine-notes">
                    Personal Routine Notes for AI
                  </label>
                  <textarea
                    id="routine-notes"
                    className="textarea-input"
                    rows={3}
                    value={settings.routineProfile.personalNotes}
                    onChange={(e) => setRoutine('personalNotes', e.target.value)}
                    placeholder="e.g. Generally wake at 8:00, classes 9–5, gym around 6 PM, prefer studying after dinner."
                  />
                </div>
              </div>
            )}

            {activeTab === 'features' && (
              <div className="settings-stack">
                <ToggleRow
                  title="Morning Briefing Pop-Up"
                  description="Shows a calm daily summary banner on your first open each morning."
                  checked={settings.enableMorningBriefing}
                  onChange={(v) => setField('enableMorningBriefing', v)}
                />
                <ToggleRow
                  title="Smart Prep &amp; Buffer Suggestions"
                  description="Asks before adding helpful prep steps (e.g. packing the night before a flight)."
                  checked={settings.enableSmartPrepSuggestions}
                  onChange={(v) => setField('enableSmartPrepSuggestions', v)}
                />
                <ToggleRow
                  title="Smart Timetable Manager"
                  description="Arranges multi-task voice brain dumps cleanly around fixed events and your routine."
                  checked={settings.enableSmartScheduler}
                  onChange={(v) => setField('enableSmartScheduler', v)}
                />
                <ToggleRow
                  title="Zero-Guilt Overdue Rollover"
                  description="Lets you Move to Today, Shrink to 15m, or Drop unfinished items from earlier days."
                  checked={settings.enableOverdueRollover}
                  onChange={(v) => setField('enableOverdueRollover', v)}
                />
                <ToggleRow
                  title="Escalating Hard Alarms (60m → 30m → 10m)"
                  description="Automatically fires repeated escalating alerts for fixed appointments & flights."
                  checked={settings.enableHardAlarms}
                  onChange={(v) => setField('enableHardAlarms', v)}
                />
                <ToggleRow
                  title="Free-Time Flex Queue Nudges"
                  description="Gently nudges you during open calendar gaps to tackle unscheduled goals (like DSA questions)."
                  checked={settings.enableBacklogNudges}
                  onChange={(v) => setField('enableBacklogNudges', v)}
                />
                <ToggleRow
                  title="Minimal Habit Streak Counter"
                  description="Shows a tiny streak pill (🔥 5d) on recurring routines without taking up space."
                  checked={settings.enableHabitStreaks}
                  onChange={(v) => setField('enableHabitStreaks', v)}
                />
              </div>
            )}

            {activeTab === 'alarms' && (
              <div className="settings-stack">
                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Default Pre-Deadline Alarm</div>
                    <div className="toggle-desc">How early Cadence alerts you before a task or deadline begins.</div>
                  </div>
                  <select
                    className="select-input setting-select"
                    value={settings.defaultReminderMinutes}
                    onChange={(e) => setField('defaultReminderMinutes', Number(e.target.value))}
                  >
                    <option value={10}>10 minutes prior</option>
                    <option value={15}>15 minutes prior</option>
                    <option value={30}>30 minutes prior</option>
                    <option value={60}>1 hour prior</option>
                    <option value={1440}>1 day prior</option>
                  </select>
                </div>

                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Alarm Tone</div>
                    <div className="toggle-desc">Synthesized chime played when a task or reminder fires.</div>
                  </div>
                  <div className="setting-select-row">
                    <select
                      className="select-input setting-select"
                      value={settings.alarmTone}
                      onChange={(e) => setField('alarmTone', e.target.value as AlarmTone)}
                    >
                      <option value="chime">Warm Marimba</option>
                      <option value="pulse">Soft Pulse</option>
                      <option value="bell">Desk Bell</option>
                    </select>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => playAlarmBurst(settings.alarmTone)}
                      title="Preview sound"
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                </div>

                <ToggleRow
                  title="Tactile Completion Sound"
                  description="Plays a crisp soft tick when checking off a task or checklist step."
                  checked={settings.soundFeedback}
                  onChange={(v) => setField('soundFeedback', v)}
                />

                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">System Notifications</div>
                    <div className="toggle-desc">
                      Current browser permission: <span className="mono">{notifStatus}</span>
                    </div>
                  </div>
                  <button type="button" className="icon-btn primary" onClick={handleEnableNotifications}>
                    {notifStatus === 'granted' ? 'Test Chime' : 'Enable Alerts'}
                  </button>
                </div>

                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">
                      {isNativeAndroidRuntime()
                        ? 'Android Doze-Proof Alarms & Battery'
                        : '1-Tap Alarm & Sound Setup'}
                    </div>
                    <div className="toggle-desc">
                      {isNativeAndroidRuntime()
                        ? 'Allow Exact Alarms and set Battery to Unrestricted so Hard Alarms fire even when your screen is asleep.'
                        : 'Configure device notifications and unlock loud alarm audio on iPhone, Mac, Windows, Linux, or Chrome.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn primary"
                    onClick={() => (onOpenAndroidPerms ? onOpenAndroidPerms() : openAndroidAlarmSettings())}
                  >
                    1-Tap Alarm Setup
                  </button>
                </div>

                {(() => {
                  const upcomingAlarms = getUpcomingAlarmSummary(
                    tasks,
                    Date.now(),
                    settings.enableHardAlarms,
                    4
                  );
                  return (
                    <div className="setting-block-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div>
                          <div className="toggle-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Bell size={14} />
                            <span>Upcoming Armed Alarms</span>
                          </div>
                          <div className="toggle-desc">
                            Next alerts scheduled to fire automatically from your active timeline.
                          </div>
                        </div>
                        <span className="status-pill mono">{upcomingAlarms.length} armed</span>
                      </div>

                      {upcomingAlarms.length === 0 ? (
                        <div className="toggle-desc" style={{ padding: '6px 0' }}>
                          No upcoming alarms queued right now. Add a timed task with Alarm On to arm alerts.
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gap: 6 }}>
                          {upcomingAlarms.map((alarm) => (
                            <div
                              key={alarm.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                                padding: '7px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--border-hairline)',
                                background: 'var(--bg-subtle)',
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {alarm.title}
                                </div>
                                <div className="toggle-desc mono" style={{ fontSize: 11 }}>
                                  {format(new Date(alarm.triggerMs), 'EEE, MMM d · HH:mm')} ·{' '}
                                  {alarm.minutesBefore
                                    ? `${alarm.minutesBefore}m before`
                                    : 'At start time'}
                                </div>
                              </div>
                              {alarm.isHard && (
                                <span
                                  className="status-pill"
                                  style={{
                                    fontSize: 10,
                                    color: 'var(--accent)',
                                    borderColor: 'var(--accent)',
                                  }}
                                >
                                  Hard
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {activeTab === 'data' && (
              <div className="settings-stack">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ics,text/calendar"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                <input
                  ref={vaultInputRef}
                  type="file"
                  accept=".json,.cadence.json,application/json"
                  style={{ display: 'none' }}
                  onChange={handleVaultFileChange}
                />

                <div className="setting-block-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                    <div>
                      <div className="toggle-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Wifi size={14} color="var(--accent)" />
                        <span>Zero-Setup Phone ↔ Laptop Sync</span>
                      </div>
                      <div className="toggle-desc">
                        {lanSyncActive
                          ? 'Live Wi-Fi LAN sync active — changes mirror automatically on the same network.'
                          : 'Scan QR or copy a snapshot link to transfer your schedule without any cloud account.'}
                      </div>
                    </div>
                    <div className="segmented" style={{ marginBottom: 0 }}>
                      <button
                        type="button"
                        className={qrMode === 'lan' ? 'active' : ''}
                        onClick={() => setQrMode('lan')}
                      >
                        Wi-Fi Live
                      </button>
                      <button
                        type="button"
                        className={qrMode === 'snapshot' ? 'active' : ''}
                        onClick={() => setQrMode('snapshot')}
                      >
                        Snapshot Link
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="Scan with phone camera to open and sync Cadence"
                        style={{
                          width: 128,
                          height: 128,
                          borderRadius: 8,
                          border: '1px solid var(--border-hairline)',
                          background: '#FFFFFF',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div style={{ width: 128, height: 128, display: 'grid', placeItems: 'center', border: '1px dashed var(--border-strong)', borderRadius: 8 }}>
                        <QrCode size={24} color="var(--text-muted)" />
                      </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0, width: '100%' }}>
                      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        {qrMode === 'lan' ? 'Open on your phone (same Wi-Fi):' : 'Offline Sync Snapshot Link:'}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: 11,
                          padding: '6px 8px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-hairline)',
                          borderRadius: 6,
                          wordBreak: 'break-all',
                          maxHeight: 56,
                          overflow: 'hidden',
                        }}
                      >
                        {lanUrls[0] && qrMode === 'lan' ? lanUrls[0] : syncUrlText || window.location.origin}
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ marginTop: 8 }}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(syncUrlText || window.location.origin);
                            onNotify('Copied sync URL to clipboard.');
                          } catch {
                            onNotify('Could not copy automatically.');
                          }
                        }}
                      >
                        <Copy size={13} />
                        <span>Copy Sync Link</span>
                      </button>
                    </div>
                  </div>
                </div>

                {canInstallPwa && (
                  <div className="setting-row-card">
                    <div style={{ flex: 1 }}>
                      <div className="toggle-title">Install Offline PWA App</div>
                      <div className="toggle-desc">
                        Install Cadence onto your desktop or phone home screen with full offline support.
                      </div>
                    </div>
                    <button type="button" className="icon-btn primary" onClick={onInstallPwa}>
                      <Smartphone size={14} />
                      <span>Install App</span>
                    </button>
                  </div>
                )}

                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Import Calendar (.ics)</div>
                    <div className="toggle-desc">
                      Export your calendar from Google or Apple Calendar and import all events in one click.
                    </div>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={14} />
                    <span>Import .ics</span>
                  </button>
                </div>

                <div className="setting-row-card">
                  <div style={{ flex: 1 }}>
                    <div className="toggle-title">Export Backup (.ics)</div>
                    <div className="toggle-desc">
                      Download your entire Cadence schedule, notes, and checklists as a standard `.ics` file.
                    </div>
                  </div>
                  <button type="button" className="icon-btn" onClick={onExportIcs}>
                    <Download size={14} />
                    <span>Export .ics</span>
                  </button>
                </div>

                {onExportVault && onRestoreVault && (
                  <div className="setting-block-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                      <div>
                        <div className="toggle-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <ShieldCheck size={14} color="var(--success)" />
                          <span>Full Data Safety Vault (.cadence.json)</span>
                        </div>
                        <div className="toggle-desc">
                          Save or restore everything in one file: tasks, Flex Queue, photos, themes, wallpapers, templates, and alarms.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="icon-btn primary" onClick={onExportVault}>
                          <Download size={14} />
                          <span>Export Vault</span>
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => vaultInputRef.current?.click()}
                        >
                          <Upload size={14} />
                          <span>Restore Vault</span>
                        </button>
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>
                          Automatic Safety Snapshots ({autoSnapshots.length}/3)
                        </span>
                        {onCreateSnapshotNow && (
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ height: 26, fontSize: 11 }}
                            onClick={onCreateSnapshotNow}
                          >
                            <RotateCcw size={12} />
                            <span>Snapshot Now</span>
                          </button>
                        )}
                      </div>

                      {autoSnapshots.length === 0 ? (
                        <div className="toggle-desc">
                          Rolling snapshots save automatically as you plan so you can recover anytime.
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gap: 6 }}>
                          {autoSnapshots.map((snap) => (
                            <div key={snap.id} className="snapshot-row">
                              <div>
                                <div className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>
                                  {format(new Date(snap.savedAtIso), 'MMM d, yyyy · HH:mm:ss')}
                                </div>
                                <div className="toggle-desc" style={{ fontSize: 11 }}>
                                  {snap.taskCount} tasks ({snap.summaryLabel})
                                </div>
                              </div>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ height: 27, fontSize: 11.5 }}
                                onClick={() => onRestoreVault(snap.vault)}
                              >
                                Restore
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="setting-block-card">
                  <div className="toggle-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <ShieldCheck size={14} color="var(--success)" />
                    <span>Privacy &amp; Security Guarantees</span>
                  </div>
                  <div className="toggle-desc" style={{ marginBottom: 10 }}>
                    Local-first storage · Zero analytics trackers · Strict production CSP · Automatic API key redaction in vault &amp; QR exports · Sanitized attachments and links.
                  </div>

                  {onWipeAllData && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', borderTop: '1px solid var(--border-hairline)', paddingTop: 10 }}>
                      <div className="toggle-desc">
                        Need a clean slate? Erase all stored tasks, snapshots, and offline PWA caches on this device.
                      </div>
                      {!confirmWipe ? (
                        <button
                          type="button"
                          className="icon-btn accent-outline"
                          onClick={() => setConfirmWipe(true)}
                        >
                          <Trash2 size={13} />
                          <span>Wipe Local Data</span>
                        </button>
                      ) : (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="icon-btn primary"
                            onClick={() => {
                              setConfirmWipe(false);
                              onWipeAllData();
                            }}
                          >
                            Confirm Erase
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setConfirmWipe(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="settings-footer">
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>All preferences save automatically</span>
            <button type="button" className="icon-btn primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
