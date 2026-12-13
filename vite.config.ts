import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, Plugin } from 'vite';

const MAX_SYNC_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap

function getLanHosts(): string[] {
  const hosts = ['localhost', '127.0.0.1', '::1'];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        hosts.push(net.address);
      }
    }
  }
  return hosts;
}

function getLanUrls(port: number): string[] {
  return getLanHosts()
    .filter((h) => h !== 'localhost' && h !== '127.0.0.1' && h !== '::1')
    .map((ip) => `http://${ip}:${port}`);
}

function extractHostname(hostOrOrigin: string | undefined): string | null {
  if (!hostOrOrigin) return null;
  try {
    if (hostOrOrigin.includes('://')) {
      return new URL(hostOrOrigin).hostname;
    }
    return new URL(`http://${hostOrOrigin}`).hostname;
  } catch {
    return null;
  }
}

function isAllowedLocalHost(hostHeader: string | undefined, originHeader: string | undefined): boolean {
  const allowed = new Set(getLanHosts());
  const reqHost = extractHostname(hostHeader);
  if (reqHost && !allowed.has(reqHost)) return false;
  if (originHeader) {
    const reqOriginHost = extractHostname(originHeader);
    if (!reqOriginHost || !allowed.has(reqOriginHost)) return false;
  }
  return true;
}

function sanitizeJsonObject(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(sanitizeJsonObject);
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      clean[k] = sanitizeJsonObject(v);
    }
    return clean;
  }
  return input;
}

function cadenceSecurityAndLanPlugin(): Plugin {
  const syncFilePath = path.resolve(process.cwd(), '.cadence-sync.json');

  const attachMiddleware = (middlewares: import('connect').Server, port = 5173) => {
    // Baseline browser security headers on all local responses
    middlewares.use((_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=(), camera=()');
      next();
    });

    middlewares.use('/api/lan-info', (req, res) => {
      if (!isAllowedLocalHost(req.headers.host, req.headers.origin)) {
        res.statusCode = 403;
        res.end(JSON.stringify({ error: 'Forbidden host/origin' }));
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ lanUrls: getLanUrls(port) }));
    });

    middlewares.use('/api/sync', (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (!isAllowedLocalHost(req.headers.host, req.headers.origin)) {
        res.statusCode = 403;
        res.end(JSON.stringify({ error: 'Forbidden host/origin' }));
        return;
      }

      if (req.method === 'GET') {
        try {
          if (fs.existsSync(syncFilePath)) {
            res.end(fs.readFileSync(syncFilePath, 'utf-8'));
            return;
          }
        } catch {
          // ignore
        }
        res.end(JSON.stringify({ updatedAt: 0, tasks: [], quickAlarms: [] }));
        return;
      }

      if (req.method === 'POST') {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let aborted = false;

        req.on('data', (chunk: Buffer) => {
          if (aborted) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_SYNC_BODY_BYTES) {
            aborted = true;
            res.statusCode = 413;
            res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });

        req.on('end', () => {
          if (aborted) return;
          try {
            const raw = Buffer.concat(chunks).toString('utf-8');
            const parsed = sanitizeJsonObject(JSON.parse(raw)) as {
              updatedAt?: unknown;
              deviceId?: unknown;
              tasks?: unknown;
              quickAlarms?: unknown;
            };
            if (!parsed || !Array.isArray(parsed.tasks) || parsed.tasks.length > 2000) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: 'Invalid sync payload' }));
              return;
            }
            const safeSnapshot = {
              updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
              deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId.slice(0, 64) : 'local',
              tasks: parsed.tasks,
              quickAlarms: Array.isArray(parsed.quickAlarms) ? parsed.quickAlarms.slice(0, 50) : [],
            };
            fs.writeFileSync(syncFilePath, JSON.stringify(safeSnapshot, null, 2), 'utf-8');
            res.end(JSON.stringify({ ok: true, updatedAt: safeSnapshot.updatedAt }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
          }
        });
        return;
      }

      res.statusCode = 405;
      res.end(JSON.stringify({ error: 'Method not allowed' }));
    });
  };

  return {
    name: 'cadence-security-and-lan-sync',
    configureServer(server) {
      attachMiddleware(server.middlewares, server.config.server.port || 5173);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares, server.config.preview.port || 4173);
    },
  };
}

function getProxyOriginForCsp(): string | null {
  const fileEnv = loadEnv('production', process.cwd(), 'VITE_');
  const raw = (process.env.VITE_AI_PROXY_URL || fileEnv.VITE_AI_PROXY_URL || '').trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function productionCspPlugin(): Plugin {
  const proxyOrigin = getProxyOriginForCsp();
  const connectSources = [
    "'self'",
    'https://generativelanguage.googleapis.com',
    ...(proxyOrigin ? [proxyOrigin] : []),
  ].join(' ');

  const cspContent = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    `connect-src ${connectSources}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  return {
    name: 'cadence-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content: cspContent,
            },
            injectTo: 'head-prepend',
          },
        ],
      };
    },
  };
}

export default defineConfig({
  plugins: [react(), cadenceSecurityAndLanPlugin(), productionCspPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom')) return 'vendor-react';
            if (id.includes('date-fns')) return 'vendor-date';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('qrcode')) return 'vendor-qr';
          }
        },
      },
    },
  },
});
