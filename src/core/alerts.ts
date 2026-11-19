import { durationMs } from './session';
import type { BreakRecord } from './types';

export type AlertKind = 'warn' | 'end' | 'remind';

export interface Alert {
  /** Epoch ms. */
  atMs: number;
  kind: AlertKind;
}

const WARN_BEFORE_MS = 60_000;
const REMIND_EVERY_MS = 60_000;
const REMIND_COUNT = 5;

/** Every sound a break will make, in time order. */
export function alertSchedule(r: BreakRecord): Alert[] {
  const end = r.startedAt + durationMs(r.kind);
  const alerts: Alert[] = [
    { atMs: end - WARN_BEFORE_MS, kind: 'warn' },
    { atMs: end, kind: 'end' },
  ];
  for (let i = 1; i <= REMIND_COUNT; i++) {
    alerts.push({ atMs: end + i * REMIND_EVERY_MS, kind: 'remind' });
  }
  return alerts;
}

/**
 * The alert to play now, out of those that became due in (afterMs, now].
 * After sleep or a restart several may be overdue and only one should sound:
 * the main signal if it was among them (she has not heard it yet), otherwise
 * the latest.
 */
export function dueAlert(schedule: Alert[], afterMs: number, now: number): Alert | null {
  const due = schedule.filter((a) => a.atMs > afterMs && a.atMs <= now);
  if (due.length === 0) return null;
  return due.find((a) => a.kind === 'end') ?? due.reduce((x, y) => (y.atMs > x.atMs ? y : x));
}
