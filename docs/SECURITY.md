# Security, Privacy & Threat Model

Cadence was designed to be safe to share across friends and multiple platforms without a user database or exposed API credentials.

---

## 1. Zero-Key Client Packaging & Edge Proxy (`cloudflare-worker/worker.js`)

Putting a raw `VITE_GEMINI_API_KEY` into a web bundle or Capacitor APK exposes it inside static JavaScript assets. Cadence avoids this via a lightweight Cloudflare Worker proxy:

1. **Server-Side Secrets Only:** `GEMINI_API_KEY` and `APP_CLIENT_TOKEN` are bound on Cloudflare via `wrangler secret put` and never exist in `src/`, `dist/`, `dist-apk/`, or `.env.example`.
2. **Client Token Gate:** Requests missing a matching `X-Cadence-Client` header receive `HTTP 401`.
3. **Model Allowlisting:** Only `gemini-3.5-flash-lite` and `gemini-3.5-transcribe` are permitted; any other model identifier is rejected with `HTTP 403`.
4. **Payload & Quota Guards:** Request bodies are capped at `6 MB`, `maxOutputTokens` is clamped to `<= 2048`, and per-IP sliding minute + daily buckets return `HTTP 429` before quota spikes can occur—while Cadence seamlessly falls back to local deterministic parsing.

---

## 2. Client-Side Input & Storage Hardening (`src/utils/security.ts`)

- **Prototype Pollution Defense:** `stripDangerousKeys()` recursively removes `__proto__`, `constructor`, and `prototype` keys when hydrating untrusted `.cadence.json` vaults, QR payloads, or AI outputs.
- **Safe Attachment & URL Handling:** `sanitizeExternalUrl()` rejects `javascript:`, `data:`, and non-HTTP(S) links; `sanitizeImageDataUrl()` validates image MIME prefixes (`image/png`, `image/jpeg`, `image/webp`) and byte caps for custom backgrounds.
- **Automatic Secret Redaction:** Even if a user enters their own personal Gemini key override inside Settings, `buildVaultPayload()` and `encodeSyncFragment()` strip `geminiApiKey` before exporting `.cadence.json` files or QR sync links.

---

## 3. Runtime Sandboxing Across Platforms

| Platform | Security Controls Applied |
| --- | --- |
| **Web / Cloudflare Pages** | Strict `<meta>` Content Security Policy (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, explicit `connect-src` allowlist) plus `public/_headers` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, `Permissions-Policy: microphone=(self), geolocation=(), camera=()`). |
| **Android APK** | `android:allowBackup="false"`, `allowMixedContent: false`, `usesCleartextTraffic` disabled, R8 bytecode/resource shrinking enabled, signing credentials isolated in gitignored `keystore.properties` / env vars. |
| **Electron Desktop** | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, static assets served over `127.0.0.1` loopback with strict security headers and path-traversal confinement (`path.resolve` prefix check), navigation blocked outside local origin. |
| **Dependencies** | Zero runtime npm audit vulnerabilities (`npm audit --omit=dev`). |
