import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE, type AppState, type BreakKind } from '../src/core/types';
import {
  cancelBreak, finishBreak, formatClock, resetToday, startBreak, suggestKind, view,
} from '../src/core/session';

const MIN = 60_000;
const at = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).getTime();
const T0 = at(19, 13, 30);

/** Finished breaks of the given kinds, one per hour starting at `from`. */
function withDone(kinds: BreakKind[], from = T0): AppState {
  let s = DEFAULT_STATE;
  kinds.forEach((k, i) => {
    const start = from + i * 60 * MIN;
    s = finishBreak(startBreak(s, k, start), start + k * MIN);
  });
  return s;
}

describe('suggestKind', () => {
  const later = T0 + 10 * 60 * MIN;
  it('suggests 15 for the first break', () => {
    expect(suggestKind(DEFAULT_STATE, T0)).toBe(15);
  });
  it('suggests 30 for the third break', () => {
    expect(suggestKind(withDone([15, 15]), later)).toBe(30);
  });
  it('suggests 15 for the third break when 30 was already used', () => {
    expect(suggestKind(withDone([15, 30]), later)).toBe(15);
  });
  it('suggests 15 after three breaks without a 30', () => {
    expect(suggestKind(withDone([15, 15, 15]), later)).toBe(15);
  });
  it('ignores yesterday', () => {
    expect(suggestKind(withDone([15, 15], at(18, 13, 30)), T0)).toBe(15);
  });
});

describe('startBreak', () => {
  it('creates one record on a double click', () => {
    const s = startBreak(startBreak(DEFAULT_STATE, 15, T0), 15, T0 + 50);
    expect(s.records).toHaveLength(1);
  });
  it('does not mutate the input state', () => {
    startBreak(DEFAULT_STATE, 15, T0);
    expect(DEFAULT_STATE.records).toHaveLength(0);
  });
});

describe('view', () => {
  const running = startBreak(DEFAULT_STATE, 15, T0);
  it('is ready with no breaks', () => {
    const v = view(DEFAULT_STATE, T0);
    expect(v).toMatchObject({ phase: 'ready', kind: 15, used15: 0, used30: 0, canCancel: false });
  });
  it('counts down while running', () => {
    const v = view(running, T0 + 14 * MIN);
    expect(v).toMatchObject({ phase: 'running', kind: 15, remainingMs: 60_000, overrunMs: 0, canCancel: false });
    expect(v.progress).toBeCloseTo(14 / 15);
  });
  it('knows when she is due back, before and after time runs out', () => {
    expect(view(running, T0 + MIN).endsAtMs).toBe(at(19, 13, 45));
    expect(view(running, T0 + 20 * MIN).endsAtMs).toBe(at(19, 13, 45));
    expect(view(startBreak(DEFAULT_STATE, 30, T0), T0).endsAtMs).toBe(at(19, 14, 0));
  });
  it('counts up in overrun', () => {
    const v = view(running, T0 + 16 * MIN + 20_000);
    expect(v).toMatchObject({ phase: 'overrun', overrunMs: 80_000, remainingMs: 0, progress: 1 });
  });
  it('clamps when the clock moved backwards', () => {
    const v = view(running, T0 - 5000);
    expect(v).toMatchObject({ phase: 'running', remainingMs: 900_000, progress: 0 });
  });
  it('counts the running break as used', () => {
    expect(view(startBreak(DEFAULT_STATE, 30, T0), T0 + MIN)).toMatchObject({ used15: 0, used30: 1 });
  });
  it('keeps a break running across the 05:00 boundary', () => {
    const s = startBreak(DEFAULT_STATE, 30, at(20, 4, 50));
    expect(view(s, at(20, 5, 10))).toMatchObject({ phase: 'running', kind: 30, remainingMs: 10 * MIN });
  });
});

describe('cancelBreak', () => {
  const running = startBreak(DEFAULT_STATE, 15, T0);
  it('is offered during the first minute', () => {
    expect(view(running, T0 + 59_000).canCancel).toBe(true);
  });
  it('removes the record within the first minute', () => {
    expect(cancelBreak(running, T0 + 59_000).records).toHaveLength(0);
  });
  it('does nothing after the first minute', () => {
    expect(cancelBreak(running, T0 + 61_000)).toBe(running);
  });
});

describe('a double click on start', () => {
  const running = startBreak(DEFAULT_STATE, 15, T0);
  it('does not finish the break it just started', () => {
    expect(finishBreak(running, T0 + 300)).toBe(running);
  });
  it('does not cancel the break it just started', () => {
    expect(cancelBreak(running, T0 + 300)).toBe(running);
  });
  it('lets her finish or cancel a second later', () => {
    expect(finishBreak(running, T0 + 1500).records[0].endedAt).toBe(T0 + 1500);
    expect(cancelBreak(running, T0 + 1500).records).toHaveLength(0);
  });
});

describe('finishBreak', () => {
  it('closes the break and returns to ready', () => {
    const s = finishBreak(startBreak(DEFAULT_STATE, 15, T0), T0 + 10 * MIN);
    expect(s.records[0].endedAt).toBe(T0 + 10 * MIN);
    expect(view(s, T0 + 11 * MIN)).toMatchObject({ phase: 'ready', used15: 1 });
  });
  it('does nothing without an active break', () => {
    expect(finishBreak(DEFAULT_STATE, T0)).toBe(DEFAULT_STATE);
  });
});

describe('formatClock', () => {
  it('rounds seconds up', () => {
    expect(formatClock(59_001)).toBe('01:00');
    expect(formatClock(60_000)).toBe('01:00');
    expect(formatClock(900_000)).toBe('15:00');
  });
  it('shows zero', () => {
    expect(formatClock(0)).toBe('00:00');
  });
});

describe('resetToday', () => {
  const later = T0 + 10 * 60 * MIN;
  it('clears today so the day starts over', () => {
    const s = resetToday(withDone([15, 15, 30]), later);
    expect(view(s, later)).toMatchObject({ phase: 'ready', kind: 15, used15: 0, used30: 0 });
  });
  it('also stops a running break', () => {
    const s = resetToday(startBreak(withDone([15]), 15, later), later + MIN);
    expect(s.records).toHaveLength(0);
  });
  it('keeps earlier days and the settings', () => {
    const yesterday = withDone([15, 30], at(18, 13, 30));
    const s = resetToday(finishBreak(startBreak(yesterday, 15, T0), T0 + 15 * MIN), later);
    expect(s.records).toEqual(yesterday.records);
    expect(s.settings).toBe(yesterday.settings);
  });
  it('returns the same state when there is nothing to clear', () => {
    expect(resetToday(DEFAULT_STATE, T0)).toBe(DEFAULT_STATE);
  });
});
