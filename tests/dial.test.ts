import { describe, expect, it } from 'vitest';
import { dialSvg, needleAngle } from '../src/ui/dial';

describe('needleAngle', () => {
  it('starts at the full break, on the right end of the scale', () => {
    expect(needleAngle(0, 15)).toBe(135);
    expect(needleAngle(-1, 15)).toBe(135);
  });
  it('reaches zero exactly when the break is used up, whatever its length', () => {
    expect(needleAngle(15, 15)).toBeCloseTo(-90);
    expect(needleAngle(30, 30)).toBeCloseTo(-90);
  });
  it('falls evenly as minutes pass', () => {
    expect(needleAngle(7.5, 15)).toBeCloseTo(22.5);
  });
  it('drops into the red zone below zero and stops at its end however long the overrun', () => {
    expect(needleAngle(16.5, 15)).toBeCloseTo(-112.5);
    expect(needleAngle(18, 15)).toBeCloseTo(-135);
    expect(needleAngle(600, 15)).toBeCloseTo(-135);
  });
});

describe('dialSvg', () => {
  const labels = (kind: 15 | 30) => [...dialSvg(kind).matchAll(/<text[^>]*class="n[^"]*"[^>]*>(\d+)</g)].map((m) => m[1]);
  it('numbers the scale in thirds of the break', () => {
    expect(labels(15)).toEqual(['0', '5', '10', '15']);
    expect(labels(30)).toEqual(['0', '10', '20', '30']);
  });
  it('has a clock, a caption and a needle to drive', () => {
    const svg = dialSvg(15);
    for (const name of ['clock', 'caption', 'needle']) expect(svg).toContain(`data-el="${name}"`);
  });
});
