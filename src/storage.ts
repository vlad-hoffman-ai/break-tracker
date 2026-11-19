import { DEFAULT_STATE, type AppState, type BreakRecord, type Settings } from './core/types';

export const STORAGE_KEY = 'break-tracker/v1';
const KEEP_MS = 7 * 86_400_000;

function isRecord(x: unknown): x is BreakRecord {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    (r.kind === 15 || r.kind === 30) &&
    Number.isFinite(r.startedAt) &&
    (r.endedAt === null || Number.isFinite(r.endedAt))
  );
}

function isSettings(x: unknown): x is Settings {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  return (
    typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1 &&
    typeof s.soundOn === 'boolean' &&
    typeof s.alwaysOnTop === 'boolean'
  );
}

/** Anything that is not a well-formed state becomes the default: a damaged file must not brick the app. */
export function parseState(raw: string | null): AppState {
  if (raw === null) return DEFAULT_STATE;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_STATE;
  }
  if (typeof data !== 'object' || data === null) return DEFAULT_STATE;
  const { records, settings } = data as Record<string, unknown>;
  if (!Array.isArray(records) || !records.every(isRecord) || !isSettings(settings)) return DEFAULT_STATE;
  if (records.filter((r) => r.endedAt === null).length > 1) return DEFAULT_STATE;
  return {
    records: records.map((r) => ({ id: r.id, kind: r.kind, startedAt: r.startedAt, endedAt: r.endedAt })),
    settings: { volume: settings.volume, soundOn: settings.soundOn, alwaysOnTop: settings.alwaysOnTop },
  };
}

/** Only today's breaks are shown; a week of history is kept in case of questions, the rest is dropped. */
export function pruneOld(s: AppState, now: number): AppState {
  const records = s.records.filter((r) => r.endedAt === null || r.startedAt >= now - KEEP_MS);
  return records.length === s.records.length ? s : { ...s, records };
}

export function loadState(): AppState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: run with defaults rather than fail to start.
  }
  return pruneOld(parseState(raw), Date.now());
}

export function saveState(s: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Nothing useful to do; the running timer still works from memory.
  }
}
