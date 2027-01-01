import { describe, expect, it } from 'vitest';
import { ACCENTS, contrast, headlineDim, textOn } from '../src/core/look';

describe('accent palette', () => {
  it('starts with the red the app has always had', () => {
    expect(ACCENTS[0]).toMatchObject({ id: 'red', color: '#e5261c' });
  });
  it('offers 10 to 15 different colours', () => {
    expect(ACCENTS.length).toBeGreaterThanOrEqual(10);
    expect(ACCENTS.length).toBeLessThanOrEqual(15);
    expect(new Set(ACCENTS.map((a) => a.id)).size).toBe(ACCENTS.length);
    expect(new Set(ACCENTS.map((a) => a.color)).size).toBe(ACCENTS.length);
  });
  it.each(ACCENTS.map((a) => [a.name, a.color]))('%s can be seen on the dark dial', (_name, color) => {
    expect(contrast(color, '#0b0b0d')).toBeGreaterThanOrEqual(3);
  });
  it.each(ACCENTS.map((a) => [a.name, a.color]))('the start button can be read on %s', (_name, color) => {
    expect(contrast(textOn(color), color)).toBeGreaterThanOrEqual(3);
  });
});

describe('contrast', () => {
  it('follows WCAG', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('headlineDim', () => {
  it('leaves a dark photo alone', () => {
    expect(headlineDim(0)).toBe(0);
    expect(headlineDim(0.5)).toBe(0);
  });
  it('brings a bright photo down to half brightness, so white text stays readable', () => {
    for (const b of [0.6, 0.8, 1]) expect(b * (1 - headlineDim(b))).toBeCloseTo(0.5);
  });
});
