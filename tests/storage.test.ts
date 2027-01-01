import { describe, expect, it } from 'vitest';
import { parseState, pruneOld } from '../src/storage';
import { DEFAULT_STATE, type AppState } from '../src/core/types';

const valid: AppState = {
  records: [
    { id: 'a', kind: 15, startedAt: 1000, endedAt: 2000 },
    { id: 'b', kind: 30, startedAt: 3000, endedAt: null },
  ],
  settings: { volume: 0.4, soundOn: false, alwaysOnTop: false, font: 'soft', accent: 'blue', background: 'custom' },
};

describe('parseState', () => {
  it('round-trips a valid state', () => {
    expect(parseState(JSON.stringify(valid))).toEqual(valid);
  });
  it.each([
    ['nothing stored', null],
    ['broken JSON', '{'],
    ['a non-object', '42'],
    ['records of the wrong type', '{"records":"x","settings":{}}'],
  ])('falls back to defaults for %s', (_name, raw) => {
    expect(parseState(raw)).toEqual(DEFAULT_STATE);
  });
  it('drops a damaged record but keeps the good ones and the settings', () => {
    const raw = JSON.stringify({ ...valid, records: [{ id: 'x', kind: 20, startedAt: 1, endedAt: 2 }, ...valid.records] });
    expect(parseState(raw)).toEqual(valid);
  });
  it('keeps the breaks when the settings are damaged', () => {
    const raw = JSON.stringify({ ...valid, settings: 'x' });
    expect(parseState(raw)).toEqual({ records: valid.records, settings: DEFAULT_STATE.settings });
  });
  it('keeps settings saved before fonts, colours and photos existed', () => {
    const raw = JSON.stringify({ ...valid, settings: { volume: 0.4, soundOn: false, alwaysOnTop: false } });
    expect(parseState(raw).settings).toEqual({
      volume: 0.4, soundOn: false, alwaysOnTop: false, font: 'poster', accent: 'red', background: 'default',
    });
  });
  it('replaces only the setting it does not recognise', () => {
    const raw = JSON.stringify({ ...valid, settings: { ...valid.settings, accent: 'mud' } });
    expect(parseState(raw).settings).toEqual({ ...valid.settings, accent: 'red' });
  });
  it('keeps only the latest of two running breaks', () => {
    const raw = JSON.stringify({ ...valid, records: [
      { id: 'a', kind: 15, startedAt: 1, endedAt: null }, { id: 'b', kind: 15, startedAt: 2, endedAt: null },
    ] });
    expect(parseState(raw).records.map((r) => r.id)).toEqual(['b']);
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
