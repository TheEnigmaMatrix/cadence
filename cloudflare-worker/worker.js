/**
 * Cadence Secure AI Proxy (Cloudflare Worker)
 * Keeps your GEMINI_API_KEY encrypted on Cloudflare servers—never bundled inside the APK or web JS.
 * Free Tier: 100,000 requests/day.
 */

const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.5-transcribe',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
]);
const MAX_BODY_BYTES = 6 * 1024 * 1024; // 6 MB (covers voice audio + timetable photos)

// Lightweight per-isolate sliding window + daily IP quota buckets
const minuteBuckets = new Map();
const dailyBuckets = new Map();

function checkRateLimit(ip, perMinuteLimit, perDayLimit) {
  const now = Date.now();
  const minWindow = Math.floor(now / 60_000);
  const dayWindow = new Date(now).toISOString().slice(0, 10);

  const mKey = `${ip}:${minWindow}`;
  const mCount = (minuteBuckets.get(mKey) || 0) + 1;
  if (mCount > perMinuteLimit) {
    return { allowed: false, reason: 'Too many requests this minute. Slow down slightly.' };
  }
  minuteBuckets.set(mKey, mCount);
  if (minuteBuckets.size > 2000) minuteBuckets.clear();

  const dKey = `${ip}:${dayWindow}`;
  const dCount = (dailyBuckets.get(dKey) || 0) + 1;
  if (dCount > perDayLimit) {
    return { allowed: false, reason: 'Daily AI limit reached for this device. Local offline engine remains active.' };
  }
  dailyBuckets.set(dKey, dCount);
  if (dailyBuckets.size > 5000) dailyBuckets.clear();

  return { allowed: true };
}

function buildCorsHeaders(origin, allowedOrigin) {
  const allowOrigin =
    allowedOrigin && allowedOrigin !== '*'
      ? origin === allowedOrigin
        ? origin
        : allowedOrigin
      : origin || '*';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Cadence-Client',
    'Access-Control-Max-Age': '86400',
    'X-Content-Type-Options': 'nosniff',
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const cors = buildCorsHeaders(origin, env.ALLOWED_ORIGIN || '*');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== 'POST' || url.pathname !== '/v1/gemini') {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: 'Proxy missing GEMINI_API_KEY secret' }), {
        status: 500,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    // Optional lightweight friend-app client token check
    if (env.APP_CLIENT_TOKEN) {
      const provided = request.headers.get('X-Cadence-Client') || '';
      if (provided !== env.APP_CLIENT_TOKEN) {
        return new Response(JSON.stringify({ error: 'Unauthorized client token' }), {
          status: 401,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
    }

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return new Response(JSON.stringify({ error: 'Payload too large' }), {
        status: 413,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const perMin = Number(env.RATE_LIMIT_PER_MIN || 25);
    const perDay = Number(env.RATE_LIMIT_PER_DAY || 120);
    const rate = checkRateLimit(ip, perMin, perDay);
    if (!rate.allowed) {
      return new Response(JSON.stringify({ error: rate.reason }), {
        status: 429,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    let body;
    try {
      const rawText = await request.text();
      if (rawText.length > MAX_BODY_BYTES) {
        return new Response(JSON.stringify({ error: 'Payload too large' }), {
          status: 413,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      body = JSON.parse(rawText);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON request' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const model = typeof body?.model === 'string' ? body.model : '';
    if (!ALLOWED_MODELS.has(model)) {
      return new Response(JSON.stringify({ error: 'Model not allowed by proxy policy' }), {
        status: 403,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const incomingPayload = body?.payload && typeof body.payload === 'object' ? body.payload : null;
    if (!incomingPayload || !Array.isArray(incomingPayload.contents)) {
      return new Response(JSON.stringify({ error: 'Missing contents array' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    // Clamp token generation to prevent quota abuse while leaving plenty of headroom for thinking + multi-action JSON
    const safeGenConfig = {
      ...(typeof incomingPayload.generationConfig === 'object' ? incomingPayload.generationConfig : {}),
      maxOutputTokens: Math.min(
        4096,
        Number(incomingPayload.generationConfig?.maxOutputTokens || 2800)
      ),
    };

    const upstreamBody = {
      contents: incomingPayload.contents,
      generationConfig: safeGenConfig,
    };
    if (incomingPayload.systemInstruction && typeof incomingPayload.systemInstruction === 'object') {
      upstreamBody.systemInstruction = incomingPayload.systemInstruction;
    }

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(upstreamBody),
      }
    );

    const responseText = await upstream.text();
    return new Response(responseText, {
      status: upstream.status,
      headers: {
        ...cors,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  },
};
