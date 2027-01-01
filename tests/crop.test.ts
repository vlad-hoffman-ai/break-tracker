import { describe, expect, it } from 'vitest';
import { initialFrame, MAX_ZOOM, outputSize, pan, visibleRect, zoomOf, zoomTo, type Frame, type Size } from '../src/core/crop';

const win: Size = { w: 400, h: 540 };
const landscape: Size = { w: 6000, h: 4000 };
const portrait: Size = { w: 3000, h: 6000 };
const tiny: Size = { w: 100, h: 50 };

/** The photo must cover the whole window: no empty strip on any side. */
function expectCovered(f: Frame, img: Size) {
  expect(f.x).toBeLessThanOrEqual(1e-6);
  expect(f.y).toBeLessThanOrEqual(1e-6);
  expect(f.x + img.w * f.scale).toBeGreaterThanOrEqual(win.w - 1e-6);
  expect(f.y + img.h * f.scale).toBeGreaterThanOrEqual(win.h - 1e-6);
}

describe('initialFrame', () => {
  it('shows the full height of a wide photo, centred', () => {
    const r = visibleRect(initialFrame(landscape, win), win);
    expect(r.h).toBeCloseTo(4000);
    expect(r.y).toBeCloseTo(0);
    expect(r.x + r.w / 2).toBeCloseTo(3000);
  });
  it('shows the full width of a tall photo, centred', () => {
    const r = visibleRect(initialFrame(portrait, win), win);
    expect(r.w).toBeCloseTo(3000);
    expect(r.y + r.h / 2).toBeCloseTo(3000);
  });
  it.each([['wide', landscape], ['tall', portrait], ['tiny', tiny]])('never stretches a %s photo', (_n, img) => {
    const f = initialFrame(img, win);
    const r = visibleRect(f, win);
    expect(r.w / r.h).toBeCloseTo(win.w / win.h);
    expectCovered(f, img);
  });
});

describe('pan', () => {
  it('moves the photo with the pointer', () => {
    const f = initialFrame(landscape, win);
    expect(pan(f, 30, 0, landscape, win).x).toBeCloseTo(f.x + 30);
  });
  it('stops at the edges of the photo', () => {
    for (const [dx, dy] of [[9999, 9999], [-9999, -9999], [9999, -9999]]) {
      expectCovered(pan(initialFrame(landscape, win), dx, dy, landscape, win), landscape);
    }
  });
});

describe('zoomTo', () => {
  const start = initialFrame(landscape, win);
  it('keeps the point under the pointer in place', () => {
    const at = { x: 120, y: 300 };
    const before = { x: (at.x - start.x) / start.scale, y: (at.y - start.y) / start.scale };
    const f = zoomTo(start, 2, at, landscape, win);
    expect((at.x - f.x) / f.scale).toBeCloseTo(before.x);
    expect((at.y - f.y) / f.scale).toBeCloseTo(before.y);
    expect(zoomOf(f, landscape, win)).toBeCloseTo(2);
  });
  it('stays between "fills the window" and the maximum', () => {
    const at = { x: 0, y: 0 };
    expect(zoomOf(zoomTo(start, 0.2, at, landscape, win), landscape, win)).toBeCloseTo(1);
    expect(zoomOf(zoomTo(start, 99, at, landscape, win), landscape, win)).toBeCloseTo(MAX_ZOOM);
  });
  it('leaves no gap when zooming back out from a corner', () => {
    const corner = pan(zoomTo(start, 3, { x: 0, y: 0 }, landscape, win), -9999, -9999, landscape, win);
    expectCovered(zoomTo(corner, 1, { x: 0, y: 0 }, landscape, win), landscape);
  });
});

describe('outputSize', () => {
  it('keeps enough detail for a high-density screen, but no more', () => {
    expect(outputSize(initialFrame(landscape, win), win)).toEqual({ w: 1200, h: 1620 });
  });
  it('does not blow up a small photo', () => {
    expect(outputSize(initialFrame(tiny, win), win)).toEqual(win);
  });
});
