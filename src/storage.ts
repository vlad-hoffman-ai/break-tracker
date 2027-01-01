import { ACCENTS, BACKGROUNDS, FONTS } from './core/look';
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

/** Field by field: settings saved by an older version lack the newer ones and must not be lost for it. */
function parseSettings(x: unknown): Settings {
  const s = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  const d = DEFAULT_STATE.settings;
  const oneOf = <T extends string>(ids: readonly T[], v: unknown, fallback: T) =>
    ids.find((id) => id === v) ?? fallback;
  return {
    volume: typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1 ? s.volume : d.volume,
    soundOn: typeof s.soundOn === 'boolean' ? s.soundOn : d.soundOn,
    alwaysOnTop: typeof s.alwaysOnTop === 'boolean' ? s.alwaysOnTop : d.alwaysOnTop,
    font: oneOf(FONTS.map((f) => f.id), s.font, d.font),
    accent: oneOf(ACCENTS.map((a) => a.id), s.accent, d.accent),
    background: oneOf(BACKGROUNDS, s.background, d.background),
  };
}

/**
 * Reads whatever can be salvaged: a damaged entry must neither brick the app
 * nor take the rest of the day's breaks down with it.
 */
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

  let good: BreakRecord[] = Array.isArray(records)
    ? records.filter(isRecord).map((r) => ({ id: r.id, kind: r.kind, startedAt: r.startedAt, endedAt: r.endedAt }))
    : [];
  // Only one break can be running; if the file claims more, trust the latest.
  const running = good.filter((r) => r.endedAt === null);
  if (running.length > 1) {
    const latest = running.reduce((x, y) => (y.startedAt > x.startedAt ? y : x));
    good = good.filter((r) => r.endedAt !== null || r === latest);
  }

  return {
    records: good,
    settings: parseSettings(settings),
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
