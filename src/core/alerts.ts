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
 * The alert to play now: the latest one that became due in (afterMs, now].
 * After sleep or a restart several may be overdue; only one should sound.
 */
export function dueAlert(schedule: Alert[], afterMs: number, now: number): Alert | null {
  let latest: Alert | null = null;
  for (const a of schedule) {
    if (a.atMs > afterMs && a.atMs <= now && (!latest || a.atMs > latest.atMs)) latest = a;
  }
  return latest;
}
