export type AiMode = 'proxy' | 'direct' | 'local';

const DEFAULT_ALLOWED_MODELS = new Set([
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.5-transcribe',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
]);

function getConfiguredProxyUrl(): string {
  const raw = import.meta.env?.VITE_AI_PROXY_URL;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

function getConfiguredClientToken(): string {
  const raw = import.meta.env?.VITE_AI_CLIENT_TOKEN;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getAiMode(userApiKey?: string): AiMode {
  const key = (userApiKey || '').trim();
  const proxyUrl = getConfiguredProxyUrl();
  if (key) return 'direct';
  if (proxyUrl) return 'proxy';
  return 'local';
}

export function hasAiCapability(userApiKey?: string): boolean {
  return getAiMode(userApiKey) !== 'local';
}

export interface ResolvedAiTarget {
  mode: 'proxy' | 'direct';
  url: string;
  headers: Record<string, string>;
  body: string;
}

export function resolveAiRequest(
  model: string,
  payload: Record<string, unknown>,
  userApiKey?: string
): ResolvedAiTarget | null {
  if (!DEFAULT_ALLOWED_MODELS.has(model)) {
    throw new Error(`Disallowed AI model: ${model}`);
  }

  const key = (userApiKey || '').trim();
  const proxyUrl = getConfiguredProxyUrl();
  const clientToken = getConfiguredClientToken();

  // Public/friend APK route: zero API key inside client bundle
  if (!key && proxyUrl) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (clientToken) headers['X-Cadence-Client'] = clientToken;
    return {
      mode: 'proxy',
      url: `${proxyUrl}/v1/gemini`,
      headers,
      body: JSON.stringify({ model, payload }),
    };
  }

  if (key) {
    return {
      mode: 'direct',
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(key)}`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    };
  }

  return null;
}

export async function callGeminiEndpoint(options: {
  model: string;
  payload: Record<string, unknown>;
  userApiKey?: string;
  timeoutMs?: number;
}): Promise<string> {
  const target = resolveAiRequest(options.model, options.payload, options.userApiKey);
  if (!target) {
    throw new Error('No AI proxy URL or API key configured.');
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
  try {
    const res = await fetch(target.url, {
      method: 'POST',
      headers: target.headers,
      body: target.body,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`AI service HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== 'string' || !text.trim()) {
      throw new Error('Empty AI response.');
    }
    return text.trim();
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function callGeminiWithFallback(options: {
  models: string[];
  payload: Record<string, unknown>;
  userApiKey?: string;
  timeoutMs?: number;
}): Promise<string> {
  let lastErr: unknown = null;
  for (let i = 0; i < options.models.length; i++) {
    const model = options.models[i];
    const perTryTimeout = i === 0 && options.models.length > 1
      ? Math.min(options.timeoutMs ?? 16_000, 9_000)
      : options.timeoutMs ?? 16_000;
    try {
      return await callGeminiEndpoint({
        model,
        payload: options.payload,
        userApiKey: options.userApiKey,
        timeoutMs: perTryTimeout,
      });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('All AI models failed.');
}
