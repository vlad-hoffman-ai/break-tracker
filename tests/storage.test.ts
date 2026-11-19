import { describe, expect, it } from 'vitest';
import { parseState, pruneOld } from '../src/storage';
import { DEFAULT_STATE, type AppState } from '../src/core/types';

const valid: AppState = {
  records: [
    { id: 'a', kind: 15, startedAt: 1000, endedAt: 2000 },
    { id: 'b', kind: 30, startedAt: 3000, endedAt: null },
  ],
  settings: { volume: 0.4, soundOn: false, alwaysOnTop: false },
};

describe('parseState', () => {
  it('round-trips a valid state', () => {
    expect(parseState(JSON.stringify(valid))).toEqual(valid);
  });
  it.each([
    ['nothing stored', null],
    ['broken JSON', '{'],
    ['records of the wrong type', '{"records":"x","settings":{}}'],
    ['an unknown break kind', JSON.stringify({ ...valid, records: [{ id: 'a', kind: 20, startedAt: 1, endedAt: 2 }] })],
    ['two running breaks', JSON.stringify({ ...valid, records: [
      { id: 'a', kind: 15, startedAt: 1, endedAt: null }, { id: 'b', kind: 15, startedAt: 2, endedAt: null },
    ] })],
    ['a volume out of range', JSON.stringify({ ...valid, settings: { ...valid.settings, volume: 7 } })],
    ['a non-object', '42'],
  ])('falls back to defaults for %s', (_name, raw) => {
    expect(parseState(raw)).toEqual(DEFAULT_STATE);
  });
});

describe('pruneOld', () => {
  const DAY = 86_400_000;
  const now = 100 * DAY;
  it('drops finished breaks older than seven days', () => {
    const s: AppState = { ...valid, records: [
      { id: 'old', kind: 15, startedAt: now - 8 * DAY, endedAt: now - 8 * DAY + 1 },
      { id: 'new', kind: 15, startedAt: now - 6 * DAY, endedAt: now - 6 * DAY + 1 },
    ] };
    expect(pruneOld(s, now).records.map((r) => r.id)).toEqual(['new']);
  });
  it('never drops a running break', () => {
    const s: AppState = { ...valid, records: [{ id: 'run', kind: 15, startedAt: now - 9 * DAY, endedAt: null }] };
    expect(pruneOld(s, now).records).toHaveLength(1);
  });
});
