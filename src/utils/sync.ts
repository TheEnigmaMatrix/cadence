import QRCode from 'qrcode';
import { TaskItem } from '../types';
import { stripDangerousKeys } from './security';
import { sanitizeTaskArray } from './vault';

const MAX_FRAGMENT_CHARS = 100_000;
const MAX_DECOMPRESSED_BYTES = 2_000_000;

export interface LanSyncSnapshot {
  updatedAt: number;
  deviceId: string;
  tasks: TaskItem[];
  quickAlarms?: Array<{ id: string; time: string; label: string }>;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encodeSyncFragment(tasks: TaskItem[]): Promise<string> {
  const json = JSON.stringify({ v: 1, tasks: tasks.slice(0, 60) });
  const rawBytes = new TextEncoder().encode(json);

  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(rawBytes));
    await writer.close();
    const compressedBuf = await new Response(cs.readable).arrayBuffer();
    return `z.${bytesToBase64Url(new Uint8Array(compressedBuf))}`;
  }

  return `p.${bytesToBase64Url(rawBytes)}`;
}

export async function decodeSyncFragment(fragment: string): Promise<TaskItem[] | null> {
  try {
    const clean = fragment.replace(/^#?sync=/, '');
    if (clean.length > MAX_FRAGMENT_CHARS) return null;
    if (clean.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
      const bytes = base64UrlToBytes(clean.slice(2));
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      await writer.write(new Uint8Array(bytes));
      await writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      if (buf.byteLength > MAX_DECOMPRESSED_BYTES) return null;
      const parsed = stripDangerousKeys(JSON.parse(new TextDecoder().decode(buf)));
      return sanitizeTaskArray(parsed?.tasks);
    }
    if (clean.startsWith('p.')) {
      const bytes = base64UrlToBytes(clean.slice(2));
      if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) return null;
      const parsed = stripDangerousKeys(JSON.parse(new TextDecoder().decode(bytes)));
      return sanitizeTaskArray(parsed?.tasks);
    }
  } catch {
    return null;
  }
  return null;
}

export function mergeTaskLists(localTasks: TaskItem[], incomingTasks: TaskItem[]): TaskItem[] {
  const map = new Map<string, TaskItem>();
  for (const t of localTasks) {
    map.set(t.id, t);
  }
  for (const inc of incomingTasks) {
    const existing = map.get(inc.id);
    if (!existing) {
      map.set(inc.id, inc);
    } else {
      // Prefer completed or richer checklist/override version if merging
      const incUpdated = inc.completedAt ? Date.parse(inc.completedAt) : 0;
      const extUpdated = existing.completedAt ? Date.parse(existing.completedAt) : 0;
      if (incUpdated >= extUpdated) {
        map.set(inc.id, {
          ...existing,
          ...inc,
          dateOverrides: {
            ...(existing.dateOverrides || {}),
            ...(inc.dateOverrides || {}),
          },
        });
      }
    }
  }
  return Array.from(map.values());
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return await QRCode.toDataURL(text, {
    width: 200,
    margin: 2,
    color: {
      dark: '#181715',
      light: '#FFFFFF',
    },
  });
}

export async function fetchLanInfo(): Promise<string[]> {
  try {
    const res = await fetch('/api/lan-info');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.lanUrls) ? data.lanUrls : [];
  } catch {
    return [];
  }
}

export async function pullLanSync(): Promise<LanSyncSnapshot | null> {
  try {
    const res = await fetch('/api/sync');
    if (!res.ok) return null;
    const raw = stripDangerousKeys(await res.json()) as Partial<LanSyncSnapshot>;
    if (!raw || typeof raw.updatedAt !== 'number') return null;
    const safeTasks = sanitizeTaskArray(raw.tasks) || [];
    return {
      updatedAt: raw.updatedAt,
      deviceId: typeof raw.deviceId === 'string' ? raw.deviceId.slice(0, 64) : 'remote',
      tasks: safeTasks,
      quickAlarms: Array.isArray(raw.quickAlarms) ? raw.quickAlarms.slice(0, 50) : undefined,
    };
  } catch {
    return null;
  }
}

export async function pushLanSync(snapshot: LanSyncSnapshot): Promise<boolean> {
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    return res.ok;
  } catch {
    return false;
  }
}
