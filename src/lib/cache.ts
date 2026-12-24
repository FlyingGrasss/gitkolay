// GitHub allows 60 anonymous requests per hour, so answers are kept in the
// visitor's browser and reused.
const FRESH_MS = 60 * 60_000;
const PREFIX = "gitkolay:v1:";

interface Entry {
  time: number;
  value: unknown;
}

const memory = new Map<string, Entry>();
const pending = new Map<string, Promise<unknown>>();

function read(key: string): Entry | null {
  const known = memory.get(key);
  if (known) return known;

  try {
    const text = localStorage.getItem(PREFIX + key);
    const entry = text ? (JSON.parse(text) as Entry) : null;
    if (entry) memory.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function clearStorage(): void {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  }
}

export function remember(rawKey: string, value: unknown): void {
  const key = rawKey.toLowerCase();
  const entry: Entry = { time: Date.now(), value };
  memory.set(key, entry);

  try {
    const text = JSON.stringify(entry);
    try {
      localStorage.setItem(PREFIX + key, text);
    } catch {
      // Full: start over instead of tracking which entry is oldest.
      clearStorage();
      localStorage.setItem(PREFIX + key, text);
    }
  } catch {
    // Storage is blocked or the answer is too big; memory still has it.
  }
}

/** Reuses a recent answer, and falls back to an old one if GitHub refuses. */
export function cached<T>(rawKey: string, load: () => Promise<T>): Promise<T> {
  const key = rawKey.toLowerCase();
  const entry = read(key);

  if (entry && Date.now() - entry.time < FRESH_MS) {
    return Promise.resolve(entry.value as T);
  }

  const running = pending.get(key);
  if (running) return running as Promise<T>;

  const result = load()
    .then(
      (value) => {
        remember(key, value);
        return value;
      },
      (error: unknown) => {
        if (entry) return entry.value as T;
        throw error;
      },
    )
    .finally(() => pending.delete(key));
  pending.set(key, result);

  return result;
}
