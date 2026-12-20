const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, Menu, nativeImage, session, shell, Tray } = require('electron');

const DIST_DIR = path.resolve(__dirname, '../dist');
const ICON_PATH = path.resolve(__dirname, '../public/pwa-512.png');
const TRAY_ICON_PATH = path.resolve(__dirname, '../public/pwa-192.png');
const PRELOAD_PATH = path.resolve(__dirname, 'preload.cjs');
const IS_SMOKE_TEST = process.argv.includes('--smoke-test');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function startLoopbackServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=(), camera=()');

      const rawPath = (req.url || '/').split('?')[0];
      const safeRel = path.posix.normalize(decodeURIComponent(rawPath)).replace(/^\/+/, '');
      let target = path.resolve(DIST_DIR, safeRel || 'index.html');

      if (target !== DIST_DIR && !target.startsWith(DIST_DIR + path.sep)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        target = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(target).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      fs.createReadStream(target).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

let activeServer = null;
let mainWindow = null;
let tray = null;
let isQuitting = false;

function createAppTray(win) {
  if (IS_SMOKE_TEST || tray) return;
  try {
    const rawPath = fs.existsSync(TRAY_ICON_PATH) ? TRAY_ICON_PATH : ICON_PATH;
    if (!fs.existsSync(rawPath)) return;
    let img = nativeImage.createFromPath(rawPath);
    if (img.isEmpty()) return;
    img = img.resize({ width: 18, height: 18 });
    tray = new Tray(img);
    tray.setToolTip('Cadence — Voice Calendar & Math Alarms');
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Show Cadence',
        click: () => {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Cadence (Stops Scheduled Alarms)',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
      if (win.isVisible()) {
        win.focus();
      } else {
        win.show();
        win.focus();
      }
    });
  } catch {
    // Tray unavailable in headless environments
  }
}

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('activate', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  const { server, origin } = await startLoopbackServer();
  activeServer = server;

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const currentUrl = webContents.getURL() || '';
    const isLocalApp = currentUrl.startsWith(origin);
    if (isLocalApp && (permission === 'media' || permission === 'notifications')) {
      callback(true);
      return;
    }
    callback(false);
  });

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 380,
    minHeight: 620,
    show: !IS_SMOKE_TEST,
    title: 'Cadence — Voice Daily Planner',
    backgroundColor: '#0E0D0B',
    autoHideMenuBar: true,
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  mainWindow = win;
  createAppTray(win);

  win.on('close', (event) => {
    if (!IS_SMOKE_TEST && !isQuitting && tray) {
      event.preventDefault();
      win.hide();
    }
  });

  ipcMain.on('cadence:wake-alarm', (_event, payload) => {
    if (!win || win.isDestroyed() || IS_SMOKE_TEST) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.setAlwaysOnTop(true, 'screen-saver');
    win.focus();
    try {
      app.focus?.({ steal: true });
      app.dock?.bounce?.(payload?.isHard ? 'critical' : 'informational');
      win.flashFrame?.(true);
    } catch {
      // ignore unsupported window manager hints
    }
    setTimeout(() => {
      if (!win.isDestroyed()) {
        win.setAlwaysOnTop(false);
        win.flashFrame?.(false);
      }
    }, 1800);
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(origin)) {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.href);
      }
    } catch {
      // ignore invalid URLs
    }
    return { action: 'deny' };
  });

  const consoleErrors = [];
  win.webContents.on('console-message', (details) => {
    if (details && details.level === 'error') {
      consoleErrors.push(details.message || String(details));
    }
  });

  if (IS_SMOKE_TEST) {
    win.webContents.on('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 700));
        const probe = await win.webContents.executeJavaScript(`(async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const title = document.title;
          const rootHtmlLen = (document.getElementById('root')?.innerHTML || '').length;
          const hasTourOrHeading = document.body.innerText.includes('Cadence');
          const hasProxyText = document.body.innerText.includes('Protected AI Proxy') || document.body.innerText.includes('Built-in Calendar');
          const cspMeta = Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]'));

          const waitFor = async (predicate, timeoutMs = 4000) => {
            const deadline = Date.now() + timeoutMs;
            while (Date.now() < deadline) {
              const val = predicate();
              if (val) return val;
              await wait(100);
            }
            return null;
          };

          // 1. Verify fresh launch has zero pre-populated tasks, close platform setup if shown, then skip spotlight tour
          const initialText = document.body.innerText;
          const initialEmptyState =
            initialText.includes('Nothing scheduled for') &&
            !initialText.includes('Evening walk') &&
            !initialText.includes('Finalize project proposal');
          const setupCloseBtn = await waitFor(() => document.querySelector('[aria-label="Close setup"]'), 1200);
          if (setupCloseBtn instanceof HTMLButtonElement) {
            setupCloseBtn.click();
            await wait(120);
          }
          const skipBtn = await waitFor(() => document.querySelector('.tour-skip-btn'), 2500);
          const tourWasOpen = Boolean(skipBtn);
          if (skipBtn instanceof HTMLButtonElement) {
            skipBtn.click();
            await waitFor(() => !document.querySelector('.tour-card'), 2000);
          }

          // 2. Open lazy-loaded Settings modal, verify controls render, then close Settings
          const settingsBtn = document.querySelector('[data-tour="settings"]');
          let settingsOpened = false;
          let settingsClosed = false;
          if (settingsBtn instanceof HTMLButtonElement) {
            settingsBtn.click();
            const dialog = await waitFor(() => document.querySelector('[role="dialog"][aria-label="Settings"]'), 4000);
            settingsOpened = Boolean(dialog);
            const closeSettings = document.querySelector('[aria-label="Close settings"]');
            if (closeSettings instanceof HTMLButtonElement) {
              closeSettings.click();
              settingsClosed = Boolean(await waitFor(() => !document.querySelector('[role="dialog"][aria-label="Settings"]'), 2000));
            }
          }

          // 3. Submit a natural-language multi-item command via VoiceDock
          let commandSubmitted = false;
          let triageOrTaskRendered = false;
          let triageModalOpened = false;
          const cmdInput = document.querySelector('input[aria-label="Task voice or text command"]');
          if (cmdInput instanceof HTMLInputElement) {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
            setter?.call(cmdInput, 'Tomorrow dentist at 4 pm, and solve 5 DSA questions');
            cmdInput.dispatchEvent(new Event('input', { bubbles: true }));
            await wait(120);
            const form = cmdInput.closest('form');
            const submitBtn = form?.querySelector('button[type="submit"]');
            if (submitBtn instanceof HTMLButtonElement && !submitBtn.disabled) {
              submitBtn.click();
              commandSubmitted = true;
              await waitFor(() => {
                if (cmdInput.value) return false;
                const triageOpen = Boolean(document.querySelector('[role="dialog"][aria-label="Voice Inbox Triage"]'));
                const bodyText = document.body.innerText;
                if (triageOpen) triageModalOpened = true;
                if (triageOpen || bodyText.includes('Dentist') || bodyText.includes('DSA')) {
                  triageOrTaskRendered = true;
                  return true;
                }
                return false;
              }, 12000);
            }
          }

          try { localStorage.clear(); } catch {}
          return {
            title,
            rootHtmlLen,
            hasTourOrHeading,
            hasProxyText,
            cspMeta,
            initialEmptyState,
            tourWasOpen,
            settingsOpened,
            settingsClosed,
            commandSubmitted,
            triageModalOpened,
            triageOrTaskRendered,
          };
        })()`);
        console.log('CADENCE_DESKTOP_SMOKE', JSON.stringify({ ...probe, consoleErrors }));
        const ok =
          probe.rootHtmlLen > 500 &&
          probe.initialEmptyState &&
          probe.settingsOpened &&
          probe.settingsClosed &&
          probe.commandSubmitted &&
          probe.triageOrTaskRendered &&
          consoleErrors.length === 0;
        app.exit(ok ? 0 : 1);
      } catch (err) {
        console.error('SMOKE_FAILED', err);
        app.exit(1);
      }
    });
  }

  await win.loadURL(origin);
});

app.on('window-all-closed', () => {
  if (activeServer) activeServer.close();
  app.quit();
});
