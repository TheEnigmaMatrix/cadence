import { AppSettings, TaskAttachment } from '../types';

const MAX_SAFE_STRING_LEN = 2000;
const MAX_SAFE_DATA_URL_LEN = 2_800_000; // ~2MB base64 ceiling

/**
 * Allows only safe http/https URLs; blocks javascript:, vbscript:, data:, file: injection.
 */
export function sanitizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_SAFE_STRING_LEN) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Allows only raster image data URLs (PNG/JPEG/WebP/GIF) to prevent SVG script injection.
 */
export function sanitizeImageDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_SAFE_DATA_URL_LEN) return null;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function sanitizeTaskAttachments(raw: unknown): TaskAttachment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: TaskAttachment[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<TaskAttachment>;
    const kind = rec.kind === 'image' ? 'image' : rec.kind === 'link' ? 'link' : null;
    if (!kind) continue;
    const safeUrl = kind === 'image' ? sanitizeImageDataUrl(rec.url) : sanitizeExternalUrl(rec.url);
    if (!safeUrl) continue;
    out.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id.slice(0, 64) : `att-${out.length}`,
      name: typeof rec.name === 'string' && rec.name ? rec.name.slice(0, 80) : 'Attachment',
      kind,
      url: safeUrl,
      addedAtIso:
        typeof rec.addedAtIso === 'string' && !Number.isNaN(Date.parse(rec.addedAtIso))
          ? rec.addedAtIso
          : new Date().toISOString(),
    });
  }
  return out.length > 0 ? out : undefined;
}

export function clampSafeText(raw: unknown, maxLen = 500): string {
  if (typeof raw !== 'string') return '';
  return raw.slice(0, maxLen);
}

/**
 * Strips prototype-pollution keys (__proto__, constructor, prototype) from untrusted JSON objects.
 */
export function stripDangerousKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((v) => stripDangerousKeys(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      clean[key] = stripDangerousKeys(val);
    }
    return clean as T;
  }
  return input;
}

/**
 * Redacts private API credentials before persisting snapshots or sharing vaults unless opted in.
 */
export function redactSecretsFromSettings(
  settings: AppSettings | undefined,
  includeApiKey = false
): AppSettings | undefined {
  if (!settings) return undefined;
  const cleanBg = sanitizeImageDataUrl(settings.customTheme?.backgroundImage) || undefined;
  return {
    ...settings,
    geminiApiKey: includeApiKey ? settings.geminiApiKey : '',
    customTheme: {
      ...settings.customTheme,
      backgroundImage: cleanBg,
    },
  };
}
