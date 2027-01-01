import { describe, expect, it } from 'vitest';
import { formatTime, journalLine } from '../src/ui/format';

const at = (h: number, m: number, s = 0) => new Date(2026, 10, 19, h, m, s).getTime();

describe('formatTime', () => {
  it('shows hours and minutes without seconds', () => {
    expect(formatTime(at(12, 15))).toBe('12:15');
    expect(formatTime(at(12, 15, 59))).toBe('12:15');
  });
  it('pads both parts', () => {
    expect(formatTime(at(0, 5))).toBe('00:05');
  });
});

describe('journalLine', () => {
  it('shows kind and real times', () => {
    expect(journalLine({ id: 'a', kind: 15, startedAt: at(13, 30), endedAt: at(13, 45) }))
      .toBe('15 мин · 13:30–13:45');
  });
  it('shows a running break with an open end', () => {
    expect(journalLine({ id: 'a', kind: 30, startedAt: at(17, 45), endedAt: null }))
      .toBe('30 мин · 17:45–…');
  });
  it('adds the overrun in minutes', () => {
    expect(journalLine({ id: 'a', kind: 15, startedAt: at(13, 30), endedAt: at(13, 47) }))
      .toBe('15 мин · 13:30–13:47 · перебор 2 мин');
  });
  it('ignores an overrun under half a minute', () => {
    expect(journalLine({ id: 'a', kind: 15, startedAt: at(13, 30), endedAt: at(13, 45, 20) }))
      .toBe('15 мин · 13:30–13:45');
  });
  it('rounds a short overrun up to one minute', () => {
    expect(journalLine({ id: 'a', kind: 15, startedAt: at(13, 30), endedAt: at(13, 45, 40) }))
      .toBe('15 мин · 13:30–13:45 · перебор 1 мин');
  });
});
