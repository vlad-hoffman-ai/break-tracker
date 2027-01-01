import { dayKey } from './day';
import type { AppState, BreakKind, BreakRecord } from './types';

export const CANCEL_WINDOW_MS = 60_000;
/**
 * The buttons of the running screen appear where the start button was, so the
 * second click of a double click lands on them. Ignore them for a moment.
 */
export const START_GUARD_MS = 1000;

export function durationMs(kind: BreakKind): number {
  return kind * 60_000;
}

export function activeRecord(s: AppState): BreakRecord | null {
  return s.records.find((r) => r.endedAt === null) ?? null;
}

/** Breaks that started in the working day containing `now`. */
export function todayRecords(s: AppState, now: number): BreakRecord[] {
  const today = dayKey(now);
  return s.records.filter((r) => dayKey(r.startedAt) === today);
}

/** The third break of the day is the long one, unless a long one was already taken. */
export function suggestKind(s: AppState, now: number): BreakKind {
  const today = todayRecords(s, now);
  return today.length === 2 && !today.some((r) => r.kind === 30) ? 30 : 15;
}

export function startBreak(s: AppState, kind: BreakKind, now: number): AppState {
  if (activeRecord(s)) return s;
  const record: BreakRecord = { id: crypto.randomUUID(), kind, startedAt: now, endedAt: null };
  return { ...s, records: [...s.records, record] };
}

export function finishBreak(s: AppState, now: number): AppState {
  const active = activeRecord(s);
  if (!active || justStarted(active, now)) return s;
  // A clock moved backwards must not produce a break that ends before it starts.
  const endedAt = Math.max(now, active.startedAt);
  return { ...s, records: s.records.map((r) => (r === active ? { ...r, endedAt } : r)) };
}

function justStarted(r: BreakRecord, now: number): boolean {
  return now >= r.startedAt && now - r.startedAt < START_GUARD_MS;
}

function withinCancelWindow(r: BreakRecord, now: number): boolean {
  return now - r.startedAt < CANCEL_WINDOW_MS;
}

export function cancelBreak(s: AppState, now: number): AppState {
  const active = activeRecord(s);
  if (!active || justStarted(active, now) || !withinCancelWindow(active, now)) return s;
  return { ...s, records: s.records.filter((r) => r !== active) };
}

/**
 * Manual "start the day over": drops today's breaks and a running one.
 * Earlier days stay, so the reset cannot eat history it does not show.
 */
export function resetToday(s: AppState, now: number): AppState {
  const today = todayRecords(s, now);
  const records = s.records.filter((r) => r.endedAt !== null && !today.includes(r));
  return records.length === s.records.length ? s : { ...s, records };
}

export interface View {
  phase: 'ready' | 'running' | 'overrun';
  /** Suggested kind when ready, the running break's kind otherwise. */
  kind: BreakKind;
  /** When the running break is over, epoch ms; 0 when ready. */
  endsAtMs: number;
  remainingMs: number;
  overrunMs: number;
  /** Elapsed share of the break, 0..1. */
  progress: number;
  canCancel: boolean;
  /** Today's breaks of each kind, including the running one. */
  used15: number;
  used30: number;
}

export function view(s: AppState, now: number): View {
  const active = activeRecord(s);
  const counted = todayRecords(s, now);
  // A break started before 05:00 and still running belongs to the screen it is shown on.
  if (active && !counted.includes(active)) counted.push(active);
  const used15 = counted.filter((r) => r.kind === 15).length;
  const used30 = counted.filter((r) => r.kind === 30).length;

  if (!active) {
    return {
      phase: 'ready', kind: suggestKind(s, now), endsAtMs: 0, remainingMs: 0, overrunMs: 0,
      progress: 0, canCancel: false, used15, used30,
    };
  }

  const total = durationMs(active.kind);
  const endsAtMs = active.startedAt + total;
  const elapsed = Math.max(0, now - active.startedAt);
  const canCancel = withinCancelWindow(active, now);
  if (elapsed >= total) {
    return {
      phase: 'overrun', kind: active.kind, endsAtMs, remainingMs: 0, overrunMs: elapsed - total,
      progress: 1, canCancel, used15, used30,
    };
  }
  return {
    phase: 'running', kind: active.kind, endsAtMs, remainingMs: total - elapsed, overrunMs: 0,
    progress: elapsed / total, canCancel, used15, used30,
  };
}

/**
 * 'mm:ss'. A countdown rounds up so it shows 00:00 only when time is really out;
 * a count-up passes 'down' so it starts from 00:00.
 */
export function formatClock(ms: number, round: 'up' | 'down' = 'up'): string {
  const secs = Math.max(0, round === 'up' ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
