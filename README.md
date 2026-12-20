# Cadence — Voice-First Daily Planner & Multi-Platform Calendar

> **Built to solve a daily annoyance:** traditional calendar apps force you to tap through five menus just to log `"go to the gym at 8 AM for the next 3 weeks"` or `"5 DSA problems today"`. **Cadence** lets you speak naturally in one continuous stream, splits fixed appointments from flexible backlog goals, schedules around your real routine, rings Doze-safe alarms on Android, and keeps every task stored locally on your device.

[![Live Web & iPhone PWA](https://img.shields.io/badge/Live_App-cadence--planner.pages.dev-D94E28?style=flat-square)](https://cadence-planner.pages.dev)
[![Downloads](https://img.shields.io/badge/Releases-Android_%7C_Win_%7C_Mac_%7C_Linux-1A1916?style=flat-square)](https://github.com/TheEnigmaMatrix/cadence-planner-releases/releases/tag/v1.0.0)
[![Platform](https://img.shields.io/badge/Stack-React_19_+_TypeScript_+_Capacitor_+_Electron-2C7A56?style=flat-square)](#tech-stack)

---

## Why I Built This

Most calendar apps are passive boxes where the user does all the cognitive work:

1. **Common-sense context is missing:** If you say *"Make an Independence Day card"*, a standard app doesn't recognize Independence Day (Aug 15) and suggest prepping a couple of days ahead—or add a commute buffer when you book a dentist visit or a flight.
2. **Every quick to-do pollutes the timeline:** Tasks like *"solve 5 DSA questions today"* don't belong as rigid calendar blocks at `14:00`. They belong in a flexible queue that nudges you when you actually have a free 25-minute gap.
3. **Rescheduling one delayed task breaks the rest of your day:** When you're running 30 minutes late, you shouldn't have to drag six cards one by one while keeping your flight/dentist anchor fixed.
4. **Sharing an AI mobile app usually leaks your API key:** Hardcoding a Gemini key inside an APK lets anyone extract it with `unzip` / `strings`. Asking friends to generate their own AI keys ruins onboarding.

Cadence addresses all four while keeping zero server-side user database: everything lives locally in browser/WebView storage, exported encrypted-free as portable `.cadence.json` Vault backups or standard `.ics` calendars, and protected AI calls route through a rate-limited Cloudflare Worker edge proxy.

---

## Core Capabilities

### 1. Voice-First Capture & Hybrid NLP Pipeline (`src/services/aiParser.ts`, `src/services/speech.ts`)
- **Dual-Engine Capture:** Uses Chromium Web Speech API with continuous session chaining (eliminating premature mid-sentence cutoffs) plus MediaRecorder audio fallback transcribed via Gemini.
- **Multi-Action Natural Language Engine:** Understands compound voice/text instructions in a single turn (e.g. *"Wake me at 6 AM with a math alarm, dentist at 3 PM tomorrow, and solve 5 DSA problems"*), automatically splitting calendar events, standalone math alarms, and Flex Queue items using `gemini-3.5-flash` with automatic `gemini-3.5-flash-lite` fallback.
- **Deterministic Offline Fallback (`parseLocally`):** Works with zero internet or quota using regex + `date-fns` parsing for dates, bare 24h/12h times, weekdays, durations, `RRULE` recurrences (`"for 3 weeks"`, `"daily"`, `"every Monday and Wednesday"`), fixed anchors (`dentist`, `flight`, `exam`), travel commute buffers, holiday awareness (IN/US), and quantity goals (`"5 DSA questions"`).
- **Live NLP Preview Strip (`src/utils/livePreview.ts`):** Highlights parsed time, recurrence, category, and anchor badges in real time as you type or speak.
- **Voice Inbox Triage (`src/components/VoiceTriageModal.tsx`):** Automatically separates multi-part speech dumps (`"Dentist tomorrow at 4, solve 5 DSA problems, pick up bags"`) into fixed timeline events vs. Flex Queue items for one-tap review.
- **Smart Prep & Commute Buffers (`src/components/PrepSuggestionsCard.tsx`):** Proposes optional prep tasks (e.g., packing before a flight, leave-early travel blocks) without cluttering your calendar unasked—toggleable in Settings.

### 2. Intelligent Scheduling & Flex Queue (`src/utils/scheduling.ts`, `src/utils/recurrence.ts`)
- **Flex Queue + Quantity Progress:** Holds unscheduled tasks (`completedCount / targetCount`) out of your hour grid and surfaces **Free-Time Nudges** whenever you have an open gap matching your routine profile.
- **Running-Late Ripple Shift (`applyRunningLateRipple`):** One tap shifts flexible upcoming tasks today by `+15m / +30m` while locking **Fixed Anchors** (`isHardAnchor`).
- **One-Tap Recurring Series Choice (`only today` vs `entire series`):** Move or skip a single occurrence via per-date `dateOverrides` without rewriting the whole `RRULE` series.
- **Zero-Guilt Overdue Rollover (`src/components/OverdueRollover.tsx`):** Reschedules missed tasks cleanly in one click instead of flashing angry red badges.
- **Energy-Aware Routine Matching (`analyzeEnergyPatterns`):** Learns from your wake/work/sleep hours in Settings and prioritizes demanding blocks during your peak focus window.
- **Single-Step Undo Stack, Drag-and-Drop Timeline, & Timetable Scanner (`src/components/TimetableScanModal.tsx`):** Reschedule/resize directly on the hourly grid or extract batch events from text or schedule screenshots.

### 3. Focus Clock, Hard Alarms & Native Android Integration
- **Unified Clock & Focus Zen Mode (`src/components/ClockModal.tsx`, `src/components/FocusZenOverlay.tsx`):** Countdown timers, standalone alarms with optional **Hard Math Alarm** toggle, SVG pie-wedge Pomodoro timer linked to tasks, and procedural Web Audio ambient focus soundscapes (rain/brown noise).
- **Escalating Hard Alarms (`src/components/AlarmOverlay.tsx`, `src/services/alarms.ts`):** Fixed anchors can alert `-60m`, `-30m`, `-10m`, and `0m`, keeping dismissal/snooze locked until a 2-digit mental math problem is solved.
- **Native Android Bridge & Persistent Alarm Engine (`android/app/src/main/java/com/cadence/planner/`):**
  - `CadenceAlarmService.java` & `CadenceAlarmActivity.java`: Foreground `mediaPlayback` looping alarm audio over lockscreen/sleep (`showWhenLocked` + `WakeLock`) with an interactive native Math-Lock keypad so alarms never silence themselves prematurely.
  - `CadenceAlarmReceiver.java` & `CadenceBootReceiver.java`: Schedules exact Doze-safe `AlarmManager` alarms (`SCHEDULE_EXACT_ALARM`) outside WebView lifecycle and restores scheduled triggers after device reboot.
  - `AndroidPermissionsModal.tsx`: First-launch **1-Tap Alarm Setup** onboarding inside the Android APK guiding users through notifications, exact alarms, unrestricted battery, and lock-screen display permissions.
  - `CadenceWidgetProvider.java` & `CadenceQuickTileService.java`: Theme-synced Android Home Screen widget and Quick Settings tile launching straight into voice capture or Focus Zen mode.
  - `MainActivityBridge.java`: JS-to-Native interface handling widget/alarm snapshots and one-tap OS permission requests.

### 4. Personal Events, Crafting & Themes (`src/styles/themes.ts`, `src/components/ThemeAtmosphere.tsx`)
- **7 Distinct Visual Themes + Custom Wallpaper Studio:** `Warm Vintage`, `Sakura Hearts`, `Winter Snow`, `Starry Midnight`, `Botanical Sage`, `Anime Twilight`, and `Minecraft Craft` (complete with CSS atmosphere overlays, custom category color palettes, and sanitized gallery wallpaper blur/dim controls).
- **Personal Milestone Vault (`src/components/PersonalModal.tsx`):** Tracks birthdays, anniversaries, and custom milestones with 3–5 day advance pop-ups (`MorningBrief`), automatically prompted when mentioned to AI.
- **16-Step Interactive Spotlight Tour (`src/components/SpotlightTour.tsx`):** Skippable guided walkthrough anchoring every control on first launch.
- **Shareable WhatsApp Invite Cards (`src/utils/inviteCard.ts`, `src/components/ShareInviteModal.tsx`)** & **QR Code Cross-Device Sync (`src/utils/sync.ts`)** + **Automatic Safety Vault Snapshots (`src/utils/vault.ts`)**.

---

## Architecture & Edge Proxy Security

```
  ┌───────────────────────────┐      HTTPS + X-Cadence-Client      ┌──────────────────────────────┐
  │ Cadence Client            │ ─────────────────────────────────► │ Cloudflare Worker Edge Proxy │
  │ (Android APK / Electron / │                                    │ (cloudflare-worker/worker.js)│
  │  Web / iPhone Safari PWA) │ ◄───────────────────────────────── │  • Holds GEMINI_API_KEY secret│
  └────────────┬──────────────┘       JSON (clamped tokens)        │  • Allowlists 2 Gemini models│
               │                                                   │  • Per-IP min/day rate limit │
               ▼                                                   └──────────────┬───────────────┘
   Local-First Persistence                                                        │
   • localStorage + Rolling Vault Snapshots (max 3)                               ▼
   • Key redaction before any export/QR sync                       Google Gemini REST API (v1beta)
   • Offline deterministic NLP fallback when offline
```

Key security & privacy safeguards (detailed in [docs/SECURITY.md](docs/SECURITY.md)):
- **Zero-Key Client Bundles:** `VITE_GEMINI_API_KEY` stays unset in release builds; requests attach a rotatable client token to the Cloudflare Worker proxy (`cloudflare-worker/worker.js`), which verifies credentials, allowlists Gemini flash/transcribe models (`gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.5-transcribe`), caps `maxOutputTokens <= 4096`, and enforces per-IP minute/day rate limits.
- **Client Input & DOM Hardening (`src/utils/security.ts`):** Prototype pollution key stripping (`__proto__`, `constructor`, `prototype`), URL protocol allowlisting (`http:`/`https:`), image MIME/byte-size sanitization for custom wallpapers/QR sync, and strict production Content Security Policy (`vite.config.ts`, `public/_headers`).
- **Desktop & Android Isolation:** Electron runs a local loopback-only HTTP origin (`127.0.0.1:0`) with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; Android sets `android:allowBackup="false"`, `allowMixedContent: false`, and R8 code/resource shrinking (`minifyEnabled true`, `shrinkResources true`).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend & UI** | React 19, TypeScript 5.8, Vite 6, `date-fns`, `lucide-react`, CSS Custom Properties |
| **AI & Speech** | Web Speech API + MediaRecorder fallback, Google Gemini API via Cloudflare Workers Edge Proxy, deterministic regex/date-fns offline NLP |
| **Mobile (Android & iOS)** | Capacitor 6 (`com.cadence.planner`), Android Java system components (`AlarmManager`, `AppWidgetProvider`, `TileService`, `JavascriptInterface`), R8 + Gradle 8.2.1, iOS Xcode scaffold |
| **Desktop** | Electron 45 + `electron-builder` 26 (Linux `tar.gz`, Windows portable `zip`, macOS `zip`) |
| **Offline & Sync** | Service Worker (`public/sw.js`), PWA Web Manifest, QR payload sync (`qrcode`), `.ics` (RFC 5545) import/export, JSON Safety Vault |
| **Verification** | `esbuild`-bundled Node `assert/strict` SSR & unit/integration runner (`scripts/verify.mjs`), live Electron Chromium interactive smoke test (`electron/main.cjs`), Android `apksigner` / `aapt2` & key-leak checks |

---

## Project Structure

```text
.
├── src/
│   ├── components/         # 24 lazy-loaded & core UI modules (Calendar, TaskList, Clock, Tour, Themes...)
│   ├── services/           # AI endpoint router, hybrid NLP parser, Web Audio alarms, Android bridge, speech
│   ├── utils/              # Scheduling, RRULE recurrence, ICS import/export, QR sync, Vault, security
│   ├── styles/             # Design tokens & 7 visual theme definitions
│   ├── data/               # Built-in Day Templates
│   └── App.tsx             # Local-first state, undo stack, morning brief, update & sync orchestration
├── cloudflare-worker/      # Edge AI proxy worker.js, wrangler.toml & deployment guide
├── android/                # Capacitor Android Gradle project + native Java alarms, widget & quick tile
├── android-native/         # Kotlin reference sources & APK build documentation
├── ios/                    # Capacitor iOS Xcode project (microphone & speech permissions configured)
├── electron/               # Hardened Electron main process + interactive Chromium smoke-test harness
├── public/                 # PWA manifest, Service Worker (sw.js), _headers, icons
├── scripts/                # Automated test suite (verify.mjs)
└── docs/                   # Deep-dive architecture & security documentation
```

---

## Getting Started (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
- **Recommended (Shared / Production):** Point `VITE_AI_PROXY_URL` to your deployed `cloudflare-worker/` endpoint (see [cloudflare-worker/DEPLOY.md](cloudflare-worker/DEPLOY.md)).
- **Local Solo Testing:** Optionally set `VITE_GEMINI_API_KEY` inside `.env.local` (gitignored).
- *Even with neither set, Cadence works cleanly using its built-in deterministic offline scheduler (`parseLocally`).*

### 3. Run Dev Server, Tests & Production Build
```bash
npm run dev      # Start Vite dev server on http://localhost:5173
npm test         # Run automated SSR, parser, recurrence, security & bridge test suite
npm run build    # Type-check (tsc -b) and emit production bundle to dist/
```

### 4. Package Native Targets
- **Android APK:** See [android-native/BUILD_APK.md](android-native/BUILD_APK.md).
- **Desktop (Linux / Windows / macOS):**
  ```bash
  npm run build
  npx electron-builder --linux tar.gz
  npx electron-builder --win zip
  npx electron-builder --mac zip
  ```
- **iOS (.ipa on macOS):** Open `ios/App/App.xcworkspace` in Xcode after `cd ios/App && pod install`.

---

## Further Reading

- [Architecture & Scheduling Internals](docs/ARCHITECTURE.md)
- [Security, Privacy & API Key Isolation](docs/SECURITY.md)
- [Cloudflare Edge AI Proxy Setup](cloudflare-worker/DEPLOY.md)
- [Android Native Build Guide](android-native/BUILD_APK.md)
