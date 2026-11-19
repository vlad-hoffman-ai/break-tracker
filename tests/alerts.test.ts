import { describe, expect, it } from 'vitest';
import { alertSchedule, dueAlert } from '../src/core/alerts';
import type { BreakRecord } from '../src/core/types';

const rec: BreakRecord = { id: 'a', kind: 15, startedAt: 0, endedAt: null };
const schedule = alertSchedule(rec);

describe('alertSchedule', () => {
  it('warns a minute before, signals at zero, reminds five times', () => {
    expect(schedule.map((a) => a.atMs)).toEqual([
      840_000, 900_000, 960_000, 1_020_000, 1_080_000, 1_140_000, 1_200_000,
    ]);
    expect(schedule.map((a) => a.kind)).toEqual([
      'warn', 'end', 'remind', 'remind', 'remind', 'remind', 'remind',
    ]);
  });
  it('is relative to the start and the kind', () => {
    const s = alertSchedule({ ...rec, kind: 30, startedAt: 1000 });
    expect(s[0]).toEqual({ atMs: 1000 + 29 * 60_000, kind: 'warn' });
    expect(s[1]).toEqual({ atMs: 1000 + 30 * 60_000, kind: 'end' });
  });
});

describe('dueAlert', () => {
  it('returns an alert that became due since the last check', () => {
    expect(dueAlert(schedule, 0, 850_000)).toEqual({ atMs: 840_000, kind: 'warn' });
  });
  it('returns null when nothing new is due', () => {
    expect(dueAlert(schedule, 850_000, 870_000)).toBeNull();
  });
  it('does not repeat an alert already seen at the boundary', () => {
    expect(dueAlert(schedule, 840_000, 850_000)).toBeNull();
  });
  it('collapses several missed reminders into the latest one', () => {
    expect(dueAlert(schedule, 950_000, 1_100_000)).toEqual({ atMs: 1_080_000, kind: 'remind' });
  });
  it('plays the main signal when the end was slept through, not a reminder', () => {
    expect(dueAlert(schedule, 0, 1_100_000)).toEqual({ atMs: 900_000, kind: 'end' });
  });
});
