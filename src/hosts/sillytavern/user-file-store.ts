// Account-scoped server file storage backed by SillyTavern / Luker native `/user/files/` endpoints:
//   - Read:   GET  /user/files/<name>          (cache: 'no-store'; 404 -> null)
//   - Write:  POST /api/files/upload           ({ name, data: base64Utf8 }; atomic writeFileSyncAtomic on server)
//   - Delete: POST /api/files/delete           ({ path: 'user/files/<name>' }; 404 -> ok)
//
// Files live under `data/<account>/user/files/`, naturally account-isolated, synced across devices,
// and included in Docker volume backups without bloating `settings.json`.
// NEVER store plaintext API keys, tokens, or auth credentials in files written through this module.
import { ctx } from './st';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface UserFileTransport {
  readText(name: string): Promise<string | null>;
  writeText(name: string, text: string): Promise<void>;
  deleteFile(name: string): Promise<void>;
}

const SAFE_USER_FILENAME_RE = /^[a-zA-Z0-9._-]{1,120}$/;

/** Strictly validate a single-segment filename (blocks `..`, `/`, `\`, control chars, dotfiles). */
export function assertSafeUserFileName(name: string): string {
  if (typeof name !== 'string') {
    throw new Error('Invalid user filename: expected string');
  }
  const trimmed = name.trim();
  if (
    !trimmed
    || trimmed !== name
    || !SAFE_USER_FILENAME_RE.test(trimmed)
    || trimmed === '.'
    || trimmed === '..'
    || trimmed.includes('..')
    || trimmed.startsWith('.')
    || trimmed.includes('/')
    || trimmed.includes('\\')
  ) {
    throw new Error(`Unsafe user filename rejected: ${JSON.stringify(name)}`);
  }
  return trimmed;
}

/** Normalize either `<name>` or `user/files/<name>` (with optional leading `/`) into a validated single-segment name. */
export function normalizeDeletableUserFileName(nameOrPath: string): string {
  if (typeof nameOrPath !== 'string') {
    throw new Error('Invalid user file path: expected string');
  }
  const stripped = nameOrPath.replace(/^\/?user\/files\//, '');
  return assertSafeUserFileName(stripped);
}

/** Encode a UTF-8 string into standard Base64 without stack overflow on multi-MB payloads. */
export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function requestHeaders(): Record<string, string> {
  try {
    const h = ctx()?.getRequestHeaders?.();
    return h && typeof h === 'object' ? { ...h } : {};
  } catch {
    return {};
  }
}

function jsonRequestHeaders(): Record<string, string> {
  return { ...requestHeaders(), 'Content-Type': 'application/json' };
}

const defaultHostTransport: UserFileTransport = {
  async readText(name: string): Promise<string | null> {
    const safeName = assertSafeUserFileName(name);
    const res = await fetch('/user/files/' + encodeURIComponent(safeName), {
      method: 'GET',
      cache: 'no-store',
      headers: requestHeaders(),
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`Reading user file "${safeName}" failed (HTTP ${res.status})`);
    }
    return await res.text();
  },

  async writeText(name: string, text: string): Promise<void> {
    const safeName = assertSafeUserFileName(name);
    const res = await fetch('/api/files/upload', {
      method: 'POST',
      headers: jsonRequestHeaders(),
      body: JSON.stringify({ name: safeName, data: toBase64Utf8(text) }),
    });
    if (!res.ok) {
      let snippet = '';
      try {
        snippet = (await res.text()).slice(0, 160);
      } catch {
        /* ignore */
      }
      throw new Error(
        `Writing user file "${safeName}" failed (HTTP ${res.status})${snippet ? `: ${snippet}` : ''}`,
      );
    }
  },

  async deleteFile(name: string): Promise<void> {
    const safeName = assertSafeUserFileName(name);
    const res = await fetch('/api/files/delete', {
      method: 'POST',
      headers: jsonRequestHeaders(),
      body: JSON.stringify({ path: 'user/files/' + safeName }),
    });
    if (res.status === 404) return;
    if (!res.ok) {
      throw new Error(`Deleting user file "${safeName}" failed (HTTP ${res.status})`);
    }
  },
};

// `undefined` = auto-detect default SillyTavern host transport; `null` = explicitly disabled; object = injected test transport.
let customTransport: UserFileTransport | null | undefined = undefined;

// Separate queues prevent deadlocks when a read-modify-write critical section (`withUserFileLock`)
// calls `writeUserTextFile` / `deleteUserFile` on the same filename.
const writeQueues = new Map<string, Promise<unknown>>();
const criticalLocks = new Map<string, Promise<unknown>>();

function enqueueOn<T>(
  queues: Map<string, Promise<unknown>>,
  key: string,
  task: () => Promise<T>,
): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(task);
  const settled = run.then(() => undefined, () => undefined);
  queues.set(key, settled);
  void settled.finally(() => {
    if (queues.get(key) === settled) {
      queues.delete(key);
    }
  });
  return run;
}

/** Inject a mock transport (or `null` to disable, `undefined` to restore host auto-detection) in tests. */
export function setUserFileTransportForTests(transport: UserFileTransport | null | undefined): void {
  customTransport = transport;
  writeQueues.clear();
  criticalLocks.clear();
}

/** Returns true when account-scoped server `/user/files/` storage is available in the current runtime. */
export function isUserFileStoreAvailable(): boolean {
  if (customTransport !== undefined) {
    return customTransport !== null;
  }
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  try {
    const c = ctx();
    return Boolean(
      c
      && typeof c.getRequestHeaders === 'function'
      && c.extensionSettings
      && typeof c.extensionSettings === 'object',
    );
  } catch {
    return false;
  }
}

function activeTransport(): UserFileTransport {
  if (!isUserFileStoreAvailable()) {
    throw new Error('SillyTavern user file store is not available in this environment');
  }
  return customTransport ?? defaultHostTransport;
}

/**
 * Serialize a multi-step read-modify-write critical section on `name` within the current tab
 * so concurrent index/snapshot updates never clobber one another.
 */
export async function withUserFileLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const safeName = assertSafeUserFileName(name);
  return enqueueOn(criticalLocks, safeName, fn);
}

/** Read a UTF-8 text file from `user/files/<name>`. Returns `null` on HTTP 404. */
export async function readUserTextFile(name: string): Promise<string | null> {
  const safeName = assertSafeUserFileName(name);
  return await activeTransport().readText(safeName);
}

/** Atomically write a UTF-8 text file to `user/files/<name>`, serialized per filename within this tab. */
export async function writeUserTextFile(name: string, text: string): Promise<void> {
  const safeName = assertSafeUserFileName(name);
  if (typeof text !== 'string') {
    throw new Error('Invalid user file content: expected string');
  }
  return enqueueOn(writeQueues, safeName, () => activeTransport().writeText(safeName, text));
}

/** Read and parse a JSON file from `user/files/<name>`. Returns `null` on 404 or malformed JSON. */
export async function readUserJsonFile<T>(name: string): Promise<T | null> {
  const raw = await readUserTextFile(name);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Serialize and atomically write a JSON file to `user/files/<name>`, serialized per filename. */
export async function writeUserJsonFile(name: string, value: unknown): Promise<void> {
  const safeName = assertSafeUserFileName(name);
  const encoded = JSON.stringify(value);
  return writeUserTextFile(safeName, encoded);
}

/** Delete a file under `user/files/` (accepts `<name>` or `user/files/<name>`). 404 is treated as already deleted. */
export async function deleteUserFile(nameOrPath: string): Promise<void> {
  const safeName = normalizeDeletableUserFileName(nameOrPath);
  return enqueueOn(writeQueues, safeName, () => activeTransport().deleteFile(safeName));
}
