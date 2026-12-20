# Cadence Architecture & Internals

This document walks through how Cadence handles natural-language task parsing, recurrence projections, scheduling algorithms, persistence, and multi-platform packaging without requiring a backend database.

---

## 1. Local-First Data Model (`src/types.ts`)

Every item stored in Cadence—fixed calendar appointment, recurring habit, flexible backlog item (`isBacklog: true`), or birthday/anniversary milestone (`category: 'personal'`)—shares a normalized `TaskItem` structure:

- **Time & Deadline Fields:** `startIso`, `endIso`, optional `deadlineIso`, `allDay`
- **Rescheduling & Lock Semantics:**
  - `isHardAnchor`: locks critical appointments (e.g., flights, dentist visits, exams) so automated ripple shifts move flexible tasks around them rather than shifting them.
  - `travelBufferMinutes` & `locationHint`: prepends automatic leave-early alerts when a physical destination or venue is detected.
- **Recurrence (`src/utils/recurrence.ts`):** Uses RFC 5545-compatible strings (e.g., `RRULE:FREQ=DAILY;COUNT=21`, `RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=12`). Instead of duplicating 50 copies into storage, individual day edits (`skip`, `frozen` for streak protection, or custom rescheduled hours) live inside a compact `dateOverrides[dateKey]` map on the single parent task.
- **Quantity Progress & Checklists:** `targetCount` / `completedCount` powers Flex Queue items like `"Solve 5 DSA questions"`, while `checklist` stores sub-steps right inside the event card.

Fresh installations deliberately start with `loadTasks()` returning `[]`—zero sample tasks are pre-seeded so every item reflects real user input.

---

## 2. Hybrid Voice & Scheduling Pipeline (`src/services/aiParser.ts`)

```
User Voice / Text
       │
       ├──► Continuous Web Speech API (or MediaRecorder audio blob -> Gemini)
       │
       ▼
resolveAiRequest() ──► Cloudflare Worker Proxy (if configured) or direct Gemini key
       │
       ├──(success + schema guard)──► normalizeAndGuardAiCommand()
       │
       └──(offline / rate-limited)──► parseLocally() deterministic NLP engine
```

1. **Continuous Speech Chaining (`src/services/speech.ts`):** Browser `SpeechRecognition` implementations often finalize on brief pauses. Cadence tracks finalized vs. interim transcripts and chains sessions until the user finishes speaking, falling back to `MediaRecorder` transcription when native speech APIs fail.
2. **Schema, Multi-Action & Bounds Guard (`normalizeAndGuardAiCommand`):** Supports single commands (`create`, `ripple_shift`, `query`, `toggle_complete`, `delete`, `reschedule`, `set_alarm`) as well as multi-action batches (`actions[]`), routing requests through `callGeminiWithFallback` (`gemini-3.5-flash` -> `gemini-3.5-flash-lite`) with clamped durations, explicit local timezone offsets, and safe string sanitization.
3. **Voice Inbox Triage:** When a single utterance yields two or more distinct items (e.g., `"Dentist at 4 PM tomorrow and 5 DSA problems today"`), Cadence splits them into a confirmation sheet classifying fixed blocks vs. Flex Queue items.

---

## 3. Scheduling Helpers (`src/utils/scheduling.ts`)

- **`findCurrentFreeWindowNudge`:** Scans today's sorted non-backlog intervals from `now` to the next scheduled block (or end of workday) and suggests a matching Flex Queue candidate when at least 25 minutes remain open.
- **`applyRunningLateRipple`:** Advances upcoming incomplete flexible events by `shiftMinutes`, skipping any task marked `isHardAnchor` cleanly.
- **`analyzeEnergyPatterns`:** Maps user-configured `routineProfile` peak hours (`peakStartHour`–`peakEndHour`) against scheduled focus/admin blocks to surface morning-brief and Weekly Pulse recommendations.

---

## 4. Storage, Snapshots & Cross-Device Sync

- **Atomic Local Storage + Auto Snapshots (`src/utils/vault.ts`):** Changes automatically maintain up to 3 rolling snapshots (`cadence.autoSnapshots.v1`) in addition to the active `cadence.tasks.v1` store.
- **Portable Vault & RFC 5545 `.ics` (`src/utils/ics.ts`):** Users can export/restore full `.cadence.json` vaults (tasks, routine preferences, themes, wallpapers, alarms, templates) or interoperate with Google/Apple calendars via standard `.ics` VEVENT import/export.
- **Keyless QR Sync (`src/utils/sync.ts`):** Encodes compacted schedules into PNG QR codes (`qrcode`) for laptop-to-phone transfers without needing any cloud account or login server.

---

## 5. Multi-Platform Delivery

- **Web & iOS Safari PWA (`public/sw.js`, `public/manifest.webmanifest`):** Offline-first Service Worker caching app bundles cleanly while never intercepting/caching API calls; installs via Safari **Add to Home Screen** on iPhone/iPad.
- **Android APK (`android/`):** Capacitor 6 WebView container augmented with exact `AlarmManager` broadcasts (`CadenceAlarmReceiver`), a looping lock-screen Foreground service + math-puzzle keypad (`CadenceAlarmService`, `CadenceAlarmActivity`), reboot alarm recovery (`CadenceBootReceiver`), first-launch permission setup (`AndroidPermissionsModal`), a live `AppWidgetProvider` (`CadenceWidgetProvider`), and a Quick Settings tile (`CadenceQuickTileService`).
- **Desktop (`electron/main.cjs`):** Electron 45 boots an internal loopback-only HTTP server (`127.0.0.1:0`) serving the production `dist/` directory with explicit security headers so Web Storage, CSP, and microphone permissions behave consistently across Linux, Windows, and macOS.
- **iOS Xcode Project (`ios/`):** Synced Capacitor Xcode workspace with `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription` pre-declared in `Info.plist` for native `.ipa` builds on macOS.
