import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';

const require = createRequire(import.meta.url);
const tmpBundle = path.resolve(process.cwd(), '.cadence-test-bundle.cjs');

esbuild.buildSync({
  stdin: {
    contents: `
      import assert from 'node:assert/strict';
      import React from 'react';
      import { renderToString } from 'react-dom/server';
      import {
        inferTaskEmoji,
        inferTravelBufferAndLocation,
        normalizeAndGuardAiCommand,
        parseLocally,
      } from './src/services/aiParser';
      import {
        analyzeEnergyPatterns,
        applyRunningLateRipple,
        computeDayWorkload,
        computeFreeSlotsText,
        computeWeeklySummary,
        findCurrentFreeWindowNudge,
        findOverlappingTaskIds,
      } from './src/utils/scheduling';
      import { computeHabitStreak, getHabitHistoryDots, occursOnDate, projectTaskToDate } from './src/utils/recurrence';
      import { exportTasksToIcs, parseIcsToTasks } from './src/utils/ics';
      import { buildInviteText, buildWhatsAppShareUrl } from './src/utils/inviteCard';
      import { extractLiveNlpHints } from './src/utils/livePreview';
      import { decodeSyncFragment, encodeSyncFragment, generateQrDataUrl, mergeTaskLists } from './src/utils/sync';
      import { buildVaultPayload, loadAutoSnapshots, parseAndValidateVaultJson, sanitizeTaskArray, saveAutoSnapshot } from './src/utils/vault';
      import { getAiMode, resolveAiRequest } from './src/services/aiEndpoint';
      import { sanitizeExternalUrl, sanitizeImageDataUrl, stripDangerousKeys } from './src/utils/security';
      import { getUpcomingAlarmSummary, findDueAlarms } from './src/services/alarms';
      import {
        buildNativeAlarmSchedulePayload,
        buildWidgetSnapshotPayload,
        detectClientPlatform,
        getAndroidAlarmPermissions,
        isDesktopRuntime,
        isNativeAndroidRuntime,
        isNativeIosRuntime,
        openAndroidAlarmSettings,
      } from './src/services/androidBridge';
      import { buildHardAlarmChallenge } from './src/components/AlarmOverlay';
      import { describePieWedgePath } from './src/components/FocusZenOverlay';
      import { TOUR_STEPS } from './src/components/SpotlightTour';
      import { applyThemeToDocument, DEFAULT_CATEGORY_COLORS, isColorDark, resolveThemeConfig, THEME_PRESETS } from './src/styles/themes';
      import { DAY_TEMPLATES } from './src/data/dayTemplates';
      import App, { hydrateStoredTasks } from './src/App';

      const docAttrs = {};
      const docStyles = {};
      globalThis.window = {
        addEventListener: () => {},
        removeEventListener: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        location: { hash: '' },
      };
      globalThis.document = {
        documentElement: {
          setAttribute: (k, v) => { docAttrs[k] = v; },
          style: { setProperty: (k, v) => { docStyles[k] = v; } },
        },
        body: { style: {} },
      };
      const storageMap = new Map();
      globalThis.localStorage = {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { storageMap.set(k, String(v)); },
      };

      const settings = {
        geminiApiKey: '',
        defaultReminderMinutes: 15,
        voiceConfirmation: false,
        soundFeedback: true,
        alarmTone: 'chime',
        theme: 'light',
        themePreset: 'warm-paper',
        customTheme: THEME_PRESETS[0].config,
        categoryColors: DEFAULT_CATEGORY_COLORS,
        country: 'IN',
        enableMorningBriefing: true,
        enableSmartPrepSuggestions: true,
        enableSmartScheduler: true,
        enableOverdueRollover: true,
        enableHabitStreaks: true,
        enableHardAlarms: true,
        enableBacklogNudges: true,
        defaultCalendarView: 'month',
        dayStartHour: 8,
        dayEndHour: 22,
        routineProfile: {
          wakeTime: '08:00',
          workStartTime: '09:00',
          workEndTime: '17:00',
          peakStartHour: 18,
          peakEndHour: 22,
          sleepTime: '23:00',
          personalNotes: '',
        },
      };

      export async function runAll() {
        const now = new Date('2026-12-19T16:00:00+05:30');

        // 1. Holiday common sense
        const ind = parseLocally('I have to make an Independence Day card', [], settings, now);
        assert.equal(ind.intent, 'create');
        assert.ok(ind.tasks[0].deadlineIso.startsWith('2027-08-15'));
        assert.ok(ind.tasks[0].startIso.startsWith('2027-08-13'));

        // 2. Recurring habit + per-day exceptions + streak
        const gymRes = parseLocally('Go to gym 8:00 a.m. for the next three weeks', [], settings, now);
        assert.equal(gymRes.tasks[0].recurrenceRule, 'RRULE:FREQ=DAILY;COUNT=21');
        const gymTask = {
          id: 'gym-1',
          ...gymRes.tasks[0],
          startIso: '2026-12-17T08:00:00+05:30',
          endIso: '2026-12-17T09:00:00+05:30',
          completed: false,
          source: 'local',
          dateOverrides: {
            '2026-12-17': { completed: true },
            '2026-12-18': { completed: true },
            '2026-12-19': { completed: true },
          },
        };
        assert.equal(computeHabitStreak(gymTask, now), 3);

        // 3. Skip & Move only today
        const skip = parseLocally('Skip gym today', [gymTask], settings, now);
        assert.equal(skip.intent, 'skip_today');
        const moveToday = parseLocally("Move today's gym to 6 pm", [gymTask], settings, now);
        assert.equal(moveToday.intent, 'reschedule');
        assert.equal(moveToday.overrideOnlyToday, true);

        // 4. Multi-task Smart Timetable
        const multi = parseLocally(
          'Tomorrow dentist, pick Misa from school at 3:00 p.m., study for two hours, and buy groceries',
          [],
          settings,
          now
        );
        assert.equal(multi.tasks.length, 4);

        // 5. Flex Queue unscheduled goals + voice progress
        const dsa = parseLocally('I want to do 5 DSA questions today', [], settings, now);
        assert.equal(dsa.tasks[0].isBacklog, true);
        assert.equal(dsa.tasks[0].targetCount, 5);
        const dsaTask = { id: 'dsa-1', ...dsa.tasks[0], completed: false, source: 'local' };
        assert.equal(occursOnDate(dsaTask, now), false);

        const prog = parseLocally('I solved 2 DSA questions', [dsaTask], settings, now);
        assert.equal(prog.intent, 'progress');
        assert.equal(prog.progressDelta, 2);

        // 6. Timezone conversion + clear completed
        const tzCall = parseLocally('Call Alex tomorrow at 10 AM EST', [], settings, now);
        assert.ok(tzCall.tasks[0].reasoning.includes('EST'));
        const clearDone = parseLocally('Clear completed tasks', [], settings, now);
        assert.equal(clearDone.intent, 'clear_completed');

        // 7. Personal prompt candidates
        const mama = parseLocally("Tomorrow is Mama's birthday", [], settings, now);
        assert.equal(mama.personalPromptCandidate.kind, 'birthday');
        const anniv = parseLocally('Our marriage anniversary is Feb 14', [], settings, now);
        assert.equal(anniv.personalPromptCandidate.kind, 'anniversary');
        assert.equal(anniv.tasks[0].title, 'Our marriage anniversary');

        // 8. Flight prep suggestions + Hard Alarms (60m, 30m, 10m)
        const flight = parseLocally('Flight tomorrow at 6:00 a.m.', [], settings, now);
        assert.equal(flight.tasks[0].hardAlarm, true);
        assert.equal(flight.suggestedPrepTasks.length, 2);

        const fixedDentist = {
          id: 'den-1',
          title: 'Dentist',
          startIso: '2026-12-19T18:00:00+05:30',
          endIso: '2026-12-19T19:00:00+05:30',
          isFixed: true,
          hardAlarm: true,
          reminderMinutes: 15,
          alarmEnabled: true,
          completed: false,
          source: 'local',
          category: 'deadline',
        };
        const fired = new Set();
        assert.equal(findDueAlarms([fixedDentist], fired, new Date('2026-12-19T17:00:10+05:30').getTime(), true)[0].minutesBefore, 60);
        assert.equal(findDueAlarms([fixedDentist], fired, new Date('2026-12-19T17:30:10+05:30').getTime(), true)[0].minutesBefore, 30);
        assert.equal(findDueAlarms([fixedDentist], fired, new Date('2026-12-19T17:50:10+05:30').getTime(), true)[0].minutesBefore, 10);

        // 9. Free window nudge + Running late ripple + Free slots + Workload + Overlaps + NLP hints
        const nudge = findCurrentFreeWindowNudge([dsaTask, fixedDentist], settings, now);
        assert.ok(nudge && nudge.freeMinutes >= 115);

        const flexToday = {
          id: 'flx-1',
          title: 'Study',
          startIso: '2026-12-19T17:15:00+05:30',
          endIso: '2026-12-19T18:00:00+05:30',
          isFixed: false,
          reminderMinutes: 15,
          alarmEnabled: true,
          completed: false,
          source: 'local',
          category: 'focus',
        };
        const ripple = applyRunningLateRipple([fixedDentist, flexToday], 60, now);
        assert.equal(ripple.movedCount, 1);
        assert.equal(ripple.nextTasks[0].startIso, fixedDentist.startIso);
        assert.ok(new Date(ripple.nextTasks[1].startIso).getTime() >= new Date(fixedDentist.endIso).getTime());

        assert.ok(computeFreeSlotsText([fixedDentist], settings, now, 3).lines.length >= 1);
        assert.equal(computeDayWorkload([fixedDentist], settings, now).scheduledHours, 1);
        assert.equal(findOverlappingTaskIds([fixedDentist, { ...flexToday, startIso: '2026-12-19T18:15:00+05:30', endIso: '2026-12-19T19:00:00+05:30' }], now).size, 2);
        assert.ok(extractLiveNlpHints('Tomorrow dentist at 4 pm').length >= 3);

        // 10. ICS + Sync + QR + Themes + Templates + Full SSR Render (12-step Tour)
        const ics = exportTasksToIcs([fixedDentist, dsaTask]);
        assert.equal(parseIcsToTasks(ics, 15).length, 2);

        const frag = await encodeSyncFragment([fixedDentist, dsaTask]);
        const decoded = await decodeSyncFragment('#sync=' + frag);
        assert.equal(decoded.length, 2);
        assert.equal(mergeTaskLists([fixedDentist], [fixedDentist, dsaTask]).length, 2);

        const qr = await generateQrDataUrl('http://10.60.116.98:5173');
        assert.ok(qr.startsWith('data:image/png;base64,'));

        assert.equal(THEME_PRESETS.length, 7);
        for (const preset of THEME_PRESETS) {
          assert.equal(isColorDark(resolveThemeConfig(preset.id, 'dark').canvas), true, preset.id + ' must have dark mode');
          assert.equal(isColorDark(resolveThemeConfig(preset.id, 'light').canvas), false, preset.id + ' must have light mode');
        }
        assert.equal(DAY_TEMPLATES.length, 3);

        const html = renderToString(React.createElement(App));
        assert.ok(html.includes('Interactive App Guide'));
        assert.ok(html.includes('Flex Queue'));
        assert.ok(html.includes('Nothing scheduled for'), 'Fresh install must start with empty schedule');
        assert.ok(!html.includes('Evening walk'), 'Pre-populated demo task must not appear on fresh launch');
        assert.ok(!html.includes('Finalize project proposal'), 'Pre-populated demo task must not appear on fresh launch');

        // 11. Wallpaper theme attr + Relative & bare-24h & multi-weekday NLP + Upcoming Alarms + Empty list persistence
        applyThemeToDocument(
          { ...THEME_PRESETS[0].config, backgroundImage: 'data:image/jpeg;base64,abc', backgroundBlur: 4, backgroundDim: 0.4 },
          'warm-paper',
          DEFAULT_CATEGORY_COLORS
        );
        assert.equal(docAttrs['data-has-wallpaper'], 'true');

        const rel = parseLocally('in 20 minutes turn off the stove', [], settings, now);
        assert.equal(rel.intent, 'create');
        assert.equal(Math.round((new Date(rel.tasks[0].startIso).getTime() - now.getTime()) / 60_000), 20);
        assert.equal(rel.tasks[0].title, 'Turn off the stove');

        const bare24 = parseLocally('Team sync 19:00', [], settings, now);
        assert.equal(new Date(bare24.tasks[0].startIso).getHours(), 19);
        assert.equal(bare24.tasks[0].title, 'Team sync');

        const multiWd = parseLocally('Yoga every Monday and Wednesday at 6 pm', [], settings, now);
        assert.equal(multiWd.tasks[0].recurrenceRule, 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=20');
        assert.equal(multiWd.tasks[0].title, 'Yoga');

        const upcoming = getUpcomingAlarmSummary([fixedDentist], now.getTime(), true, 4);
        assert.equal(upcoming.length, 4);
        assert.deepEqual(
          upcoming.map((u) => u.minutesBefore ?? 0),
          [60, 30, 10, 0]
        );

        const emptyHydrated = hydrateStoredTasks('[]');
        assert.ok(Array.isArray(emptyHydrated) && emptyHydrated.length === 0);
        assert.equal(hydrateStoredTasks(null), null);

        // 12. Commute buffer, Emoji, Mixed-bucket Voice Triage, Pie Timer, Hard Alarm math, Freeze Streak, Weekly Pulse & Energy, Android Widget
        assert.equal(inferTaskEmoji('Morning gym workout', 'routine'), '🏋️');
        assert.equal(inferTravelBufferAndLocation('Flight at Terminal 2').travelBufferMinutes, 45);

        const triageCmd = parseLocally(
          'Pay wifi bill, do 5 DSA questions, call Alex at 5 pm',
          [],
          settings,
          now
        );
        assert.ok(Array.isArray(triageCmd.triageItems) && triageCmd.triageItems.length === 3);

        assert.ok(describePieWedgePath(110, 110, 80, 0.5).startsWith('M 110 110'));
        const challenge = buildHardAlarmChallenge(42);
        assert.equal(challenge.answer, challenge.a + challenge.b);

        const frozenHabit = {
          ...gymTask,
          dateOverrides: {
            '2026-12-17': { completed: true },
            '2026-12-18': { frozen: true },
            '2026-12-19': { completed: true },
          },
        };
        assert.equal(computeHabitStreak(frozenHabit, now), 2);
        assert.equal(getHabitHistoryDots(frozenHabit, now, 14).length, 14);

        const pulse = computeWeeklySummary([fixedDentist, frozenHabit], now);
        assert.ok(pulse.totalPlanned >= 2);
        assert.equal(pulse.bestStreak, 2);

        const energySamples = [
          { ...fixedDentist, id: 'e1', startIso: '2026-12-15T19:00:00+05:30', endIso: '2026-12-15T20:00:00+05:30', completed: true },
          { ...fixedDentist, id: 'e2', startIso: '2026-12-16T19:00:00+05:30', endIso: '2026-12-16T20:00:00+05:30', completed: true },
          { ...fixedDentist, id: 'e3', startIso: '2026-12-17T08:00:00+05:30', endIso: '2026-12-17T09:00:00+05:30', completed: false },
        ];
        const energySettings = {
          ...settings,
          routineProfile: { ...settings.routineProfile, peakStartHour: 8, peakEndHour: 11 },
        };
        const insight = analyzeEnergyPatterns(energySamples, energySettings, now);
        assert.ok(insight && insight.recommendedPeakStart === 18);

        const widgetSnap = buildWidgetSnapshotPayload([fixedDentist], settings, now);
        assert.equal(widgetSnap.theme.preset, 'warm-paper');
        assert.ok(widgetSnap.items.length >= 1);

        // 13. WhatsApp Invite Card text/URL + Full JSON Vault Backup & Auto-Snapshots
        const inviteTxt = buildInviteText({ ...fixedDentist, location: 'City Clinic' });
        assert.ok(inviteTxt.includes('Dentist') && inviteTxt.includes('City Clinic'));
        assert.ok(buildWhatsAppShareUrl(fixedDentist).startsWith('https://wa.me/?text='));

        const vault = buildVaultPayload({
          tasks: [fixedDentist, dsaTask],
          settings,
          customTemplates: [],
          quickAlarms: [{ id: 'qa1', time: '07:30', label: 'Wake' }],
        });
        const restored = parseAndValidateVaultJson(JSON.stringify(vault));
        assert.equal(restored.tasks.length, 2);
        assert.equal(restored.quickAlarms.length, 1);
        assert.throws(() => parseAndValidateVaultJson('{"tasks": "bad"}'));

        saveAutoSnapshot(vault, true);
        saveAutoSnapshot(vault, true);
        saveAutoSnapshot(vault, true);
        saveAutoSnapshot(vault, true);
        assert.equal(loadAutoSnapshots().length, 3);

        // 14. Security & Privacy hardening tests (XSS, SVG, CSS injection, prototype pollution, secret redaction)
        assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
        assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
        assert.equal(sanitizeExternalUrl('https://cadence.app/docs'), 'https://cadence.app/docs');

        assert.equal(sanitizeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
        assert.equal(sanitizeImageDataUrl('x);background:url(https://evil.test)'), null);
        assert.ok(sanitizeImageDataUrl('data:image/png;base64,iVBORw0KGgo='));

        const polluted = stripDangerousKeys(JSON.parse('{"title":"ok","__proto__":{"p":1},"constructor":{"x":2}}'));
        assert.equal(Object.prototype.hasOwnProperty.call(polluted, '__proto__'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(polluted, 'constructor'), false);

        const secretVault = buildVaultPayload({
          tasks: [fixedDentist],
          settings: { ...settings, geminiApiKey: 'SECRET_KEY_TEST' },
        });
        assert.equal(secretVault.settings.geminiApiKey, '');

        const cleanedTasks = sanitizeTaskArray([
          {
            ...fixedDentist,
            attachments: [
              { id: 'bad1', name: 'xss', kind: 'link', url: 'javascript:alert(1)', addedAtIso: now.toISOString() },
              { id: 'bad2', name: 'svg', kind: 'image', url: 'data:image/svg+xml;base64,PHN2Zw==', addedAtIso: now.toISOString() },
              { id: 'ok1', name: 'docs', kind: 'link', url: 'https://example.com', addedAtIso: now.toISOString() },
            ],
          },
        ]);
        assert.equal(cleanedTasks[0].attachments.length, 1);
        assert.equal(cleanedTasks[0].attachments[0].id, 'ok1');

        // 15. AI mistake / malformed Gemini output resilience
        const badAi = normalizeAndGuardAiCommand(
          {
            intent: 'create',
            tasks: [
              {
                title: 'Lab review',
                startIso: '2026-12-20T18:00:00+05:30',
                endIso: '2026-12-20T17:00:00+05:30', // reversed end < start!
                category: 'not-a-valid-category',
              },
              {
                title: 'Broken date',
                startIso: 'invalid-date',
                endIso: 'also-bad',
              },
            ],
          },
          'Lab review tomorrow 6pm',
          [],
          settings,
          now
        );
        assert.equal(badAi.intent, 'create');
        assert.ok(new Date(badAi.tasks[0].endIso).getTime() > new Date(badAi.tasks[0].startIso).getTime());
        assert.equal(badAi.tasks[0].category, 'personal');
        assert.equal(Number.isNaN(Date.parse(badAi.tasks[1].startIso)), false);

        const emptyAiFallback = normalizeAndGuardAiCommand(
          { intent: 'create', tasks: [] },
          'Gym tomorrow at 7am',
          [],
          settings,
          now
        );
        assert.equal(emptyAiFallback.engine, 'local');
        assert.equal(emptyAiFallback.tasks.length, 1);

        const ghostDelete = normalizeAndGuardAiCommand(
          { intent: 'delete', targetTaskId: 'ghost-999' },
          'Buy milk tomorrow',
          [fixedDentist],
          settings,
          now
        );
        assert.equal(ghostDelete.engine, 'local');
        assert.equal(ghostDelete.intent, 'create');

        // 16. AI Proxy routing (zero key inside APK/web bundle + client token + model allowlist)
        assert.equal(getAiMode(''), 'proxy');
        assert.equal(getAiMode('USER_OVERRIDE_KEY'), 'direct');
        const proxied = resolveAiRequest('gemini-3.5-flash-lite', { contents: [] }, '');
        assert.equal(proxied.mode, 'proxy');
        assert.equal(proxied.url, 'https://cadence-proxy.example.workers.dev/v1/gemini');
        assert.equal(proxied.headers['X-Cadence-Client'], 'tok-123');
        assert.equal(proxied.url.includes('?key='), false);

        const directOverride = resolveAiRequest('gemini-3.5-flash-lite', { contents: [] }, 'USER_KEY');
        assert.equal(directOverride.mode, 'direct');
        assert.throws(() => resolveAiRequest('gemini-pro-unauthorized', { contents: [] }, ''));

        // 17. Detailed 16-step Spotlight Tour covers every feature & every target anchor exists in SSR HTML
        assert.equal(TOUR_STEPS.length, 16);
        for (const step of TOUR_STEPS) {
          assert.ok(step.tips.length >= 1, 'Tour step missing tips: ' + step.target);
          assert.ok(html.includes('data-tour="' + step.target + '"'), 'Missing anchor in SSR HTML: ' + step.target);
        }

        // 18. Pre-deployment checks: Android bridge hooks
        assert.equal(isNativeAndroidRuntime(), false);
        assert.equal(openAndroidAlarmSettings(), false);
        globalThis.window.CadenceAndroid = { openAlarmOptimizationSettings: () => true };
        assert.equal(isNativeAndroidRuntime(), true);
        assert.equal(openAndroidAlarmSettings(), true);
        delete globalThis.window.CadenceAndroid;

        // 19. Multi-alarm command accuracy, passed-time rollover, math-lock preservation & quickAlarms native payload
        const lateNight = new Date('2026-12-19T22:00:00+05:30');
        const single1pm = parseLocally('set alarm for 1 pm', [], settings, now);
        assert.equal(single1pm.tasks.length, 1);
        assert.equal(new Date(single1pm.tasks[0].startIso).getHours(), 13);
        assert.equal(single1pm.tasks[0].reminderMinutes, 0);

        const multiAlarmsNight = parseLocally('set alarm for 7 am and 9 am with math problems', [], settings, lateNight);
        assert.equal(multiAlarmsNight.tasks.length, 2);
        assert.equal(new Date(multiAlarmsNight.tasks[0].startIso).getDate(), 20);
        assert.equal(new Date(multiAlarmsNight.tasks[0].startIso).getHours(), 7);
        assert.equal(new Date(multiAlarmsNight.tasks[1].startIso).getHours(), 9);
        assert.equal(multiAlarmsNight.tasks[0].hardAlarm, true);
        assert.equal(multiAlarmsNight.tasks[1].hardAlarm, true);

        const threeAlarmsTomorrow = parseLocally('tomorrow put alarm at 1 pm, 4 pm and 7 pm with math problem', [], settings, now);
        assert.equal(threeAlarmsTomorrow.tasks.length, 3);
        assert.deepEqual(threeAlarmsTomorrow.tasks.map((t) => new Date(t.startIso).getHours()), [13, 16, 19]);
        assert.ok(threeAlarmsTomorrow.tasks.every((t) => t.hardAlarm === true && t.reminderMinutes === 0));

        // Passed times (1 pm & 4 pm when now=4:00 pm) roll to tomorrow while 7 pm stays tonight, all future!
        const threeAlarmsMixed = parseLocally('put alarm at 1 pm, 4 pm and 7 pm with math problem', [], settings, now);
        assert.equal(threeAlarmsMixed.tasks.length, 3);
        assert.ok(threeAlarmsMixed.tasks.every((t) => new Date(t.startIso).getTime() > now.getTime()));
        assert.deepEqual(threeAlarmsMixed.tasks.map((t) => new Date(t.startIso).getHours()), [19, 13, 16]);

        // Guard against Gemini returning UTC-shifted or past timestamps on multi-alarms
        const driftedAi = normalizeAndGuardAiCommand(
          {
            intent: 'create',
            tasks: [
              { title: 'Morning Alarm 1', startIso: '2026-12-19T07:00:00Z', endIso: '2026-12-19T07:15:00Z', hardAlarm: false },
              { title: 'Morning Alarm 2', startIso: '2026-12-19T09:00:00Z', endIso: '2026-12-19T09:15:00Z', hardAlarm: false },
            ],
          },
          'set alarm for 7 am and 9 am with math problem',
          [],
          settings,
          lateNight
        );
        assert.equal(driftedAi.tasks.length, 2);
        assert.equal(new Date(driftedAi.tasks[0].startIso).getHours(), 7);
        assert.equal(new Date(driftedAi.tasks[1].startIso).getHours(), 9);
        assert.ok(new Date(driftedAi.tasks[0].startIso).getTime() > lateNight.getTime());
        assert.equal(driftedAi.tasks[0].hardAlarm, true);
        assert.equal(driftedAi.tasks[1].hardAlarm, true);

        // Study goal "5 math problems" stays in Flex Queue instead of falsely turning into Hard Alarm
        const mathStudy = parseLocally('do 5 math problems today', [], settings, now);
        assert.equal(mathStudy.tasks[0].isBacklog, true);
        assert.equal(mathStudy.tasks[0].targetCount, 5);
        assert.equal(mathStudy.tasks[0].hardAlarm, false);

        const nativePayload = buildNativeAlarmSchedulePayload([fixedDentist], true, now.getTime(), [
          { id: 'qa-morning', time: '07:00', label: 'Wake Up Math', hardAlarm: true },
        ]);
        assert.ok(nativePayload.some((a) => a.taskId === 'qa-morning' && a.isHard === true));

        // 20. Multi-action AI orchestration + Full Flash model routing + First-launch Android permissions check
        const fullFlashReq = resolveAiRequest('gemini-3.5-flash', { contents: [] }, '');
        assert.equal(fullFlashReq.mode, 'proxy');

        const compoundAi = normalizeAndGuardAiCommand(
          {
            actions: [
              {
                intent: 'create',
                tasks: [
                  { title: 'Wake Up', startIso: '2026-12-20T07:00:00+05:30', endIso: '2026-12-20T07:15:00+05:30', hardAlarm: true },
                ],
              },
              { intent: 'complete', targetTaskId: fixedDentist.id },
              { intent: 'ripple_shift', shiftMinutes: 45 },
            ],
            spokenReply: 'Set wake up math alarm, marked Dentist done, and shifted tasks by 45m.',
          },
          'set alarm for 7 am with math problem, mark dentist done, and shift tasks by 45 mins',
          [fixedDentist],
          settings,
          lateNight
        );
        assert.equal(compoundAi.intent, 'create');
        assert.equal(compoundAi.actions.length, 2);
        assert.equal(compoundAi.actions[0].intent, 'complete');
        assert.equal(compoundAi.actions[1].intent, 'ripple_shift');
        assert.equal(compoundAi.actions[1].shiftMinutes, 45);

        // Salvage legacy mixed response (intent=ripple_shift + tasks=[...]) without dropping created alarms
        const salvagedLegacy = normalizeAndGuardAiCommand(
          {
            intent: 'ripple_shift',
            shiftMinutes: 60,
            tasks: [
              { title: 'Alarm 7 AM', startIso: '2026-12-20T07:00:00+05:30', endIso: '2026-12-20T07:15:00+05:30' },
            ],
          },
          'set alarm for 7 am tomorrow with math and shift tasks by 1 hour',
          [],
          settings,
          lateNight
        );
        assert.equal(salvagedLegacy.intent, 'create');
        assert.equal(salvagedLegacy.tasks[0].hardAlarm, true);
        assert.equal(salvagedLegacy.actions[0].intent, 'ripple_shift');

        const defaultPerms = getAndroidAlarmPermissions();
        assert.equal(defaultPerms.exactAlarms, true);
        globalThis.window.CadenceAndroid = {
          getAlarmPermissionStatus: () =>
            JSON.stringify({ notifications: true, exactAlarms: false, batteryUnrestricted: false, fullScreenLock: true }),
        };
        const partialPerms = getAndroidAlarmPermissions();
        assert.equal(partialPerms.exactAlarms, false);
        assert.equal(partialPerms.batteryUnrestricted, false);
        delete globalThis.window.CadenceAndroid;

        // 21. Cross-platform bridge detection (macOS / Windows / Linux Desktop + Native iOS)
        globalThis.window.CadenceDesktop = { isDesktop: true, platform: 'darwin' };
        assert.equal(isDesktopRuntime(), true);
        assert.equal(detectClientPlatform(), 'desktop_mac');
        delete globalThis.window.CadenceDesktop;

        globalThis.window.webkit = { messageHandlers: { cadenceIos: { postMessage: () => {} } } };
        assert.equal(isNativeIosRuntime(), true);
        assert.equal(detectClientPlatform(), 'ios_native');
        delete globalThis.window.webkit;

        // 22. Relative power-nap & countdown alarms preserve exact offset (never snap to nextHour 17:00)
        const now1602 = new Date('2026-12-20T16:02:00+05:30');
        const now1603 = new Date('2026-12-20T16:03:00+05:30');
        const localNap = parseLocally('set a 15-minute power nap alarm with math problem', [], settings, now1602);
        assert.equal(new Date(localNap.tasks[0].startIso).getHours(), 16);
        assert.equal(new Date(localNap.tasks[0].startIso).getMinutes(), 17);
        assert.equal(localNap.tasks[0].hardAlarm, true);

        const fromNowAlarm = parseLocally('wake me 15 minutes from now with math', [], settings, now1602);
        assert.equal(new Date(fromNowAlarm.tasks[0].startIso).getHours(), 16);
        assert.equal(new Date(fromNowAlarm.tasks[0].startIso).getMinutes(), 17);

        // AI computed 4:17 PM while client clock is 16:03 -> must preserve 16:17 (NOT 17:00 or 16:18)
        const aiNapExact = normalizeAndGuardAiCommand(
          {
            actions: [
              {
                intent: 'create',
                tasks: [
                  {
                    title: '15-Minute Power Nap Alarm',
                    startIso: '2026-12-20T16:17:00+05:30',
                    endIso: '2026-12-20T16:32:00+05:30',
                    isFixed: true,
                    hardAlarm: true,
                    reminderMinutes: 0,
                  },
                ],
              },
            ],
            spokenReply: "I've set a hard math alarm for 4:17 PM, exactly 15 minutes from now.",
          },
          'set a 15-minute power nap alarm with math problem',
          [],
          settings,
          now1603
        );
        assert.equal(new Date(aiNapExact.tasks[0].startIso).getHours(), 16);
        assert.equal(new Date(aiNapExact.tasks[0].startIso).getMinutes(), 17);

        // Non-alarm future event "tomorrow go to gym for 1 hour" stays tomorrow morning, not 1h countdown
        const tomorrowGym = parseLocally('tomorrow go to gym for 1 hour', [], settings, now1602);
        assert.equal(new Date(tomorrowGym.tasks[0].startIso).getDate(), 21);

        return {
          ok: true,
          themes: THEME_PRESETS.length,
          templates: DAY_TEMPLATES.length,
          tourSteps: TOUR_STEPS.length,
          qrBytes: qr.length,
          ssrChars: html.length,
        };
      }
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  define: {
    'import.meta.env': JSON.stringify({
      VITE_GEMINI_API_KEY: '',
      VITE_AI_PROXY_URL: 'https://cadence-proxy.example.workers.dev',
      VITE_AI_CLIENT_TOKEN: 'tok-123',
    }),
  },
  bundle: true,
  platform: 'node',
  outfile: tmpBundle,
});

try {
  for (const rel of ['public/pwa-192.png', 'public/pwa-512.png', 'public/_headers', 'public/robots.txt', 'public/manifest.webmanifest']) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), rel)), 'Missing deployment asset: ' + rel);
  }
  const mod = require(tmpBundle);
  const summary = await mod.runAll();
  console.log('CADENCE_TEST_SUITE_PASSED', summary);
} finally {
  if (fs.existsSync(tmpBundle)) fs.unlinkSync(tmpBundle);
}
