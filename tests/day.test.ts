import { describe, expect, it } from 'vitest';
import { dayKey } from '../src/core/day';

const at = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).getTime();

describe('dayKey', () => {
  it('keeps 04:59 in the previous day', () => {
    expect(dayKey(at(20, 4, 59))).toBe(dayKey(at(19, 12, 0)));
    expect(dayKey(at(20, 4, 59))).toBe('2026-11-19');
  });
  it('starts a new day at 05:00', () => {
    expect(dayKey(at(20, 5, 0))).toBe('2026-11-20');
  });
});
