/** Placing a photo in the window: it can be moved and enlarged but always covers the window. */

export interface Size {
  w: number;
  h: number;
}

/** The photo's top-left corner in window pixels, and window pixels per photo pixel. */
export interface Frame {
  x: number;
  y: number;
  scale: number;
}

export const MAX_ZOOM = 4;
/** Saved pixels per window pixel; enough for a display at 300%. */
const MAX_DENSITY = 3;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** The smallest scale at which the photo fills the window. */
function coverScale(photo: Size, win: Size): number {
  return Math.max(win.w / photo.w, win.h / photo.h);
}

function place(x: number, y: number, scale: number, photo: Size, win: Size): Frame {
  return {
    x: clamp(x, win.w - photo.w * scale, 0),
    y: clamp(y, win.h - photo.h * scale, 0),
    scale,
  };
}

export function initialFrame(photo: Size, win: Size): Frame {
  const scale = coverScale(photo, win);
  return place((win.w - photo.w * scale) / 2, (win.h - photo.h * scale) / 2, scale, photo, win);
}

export function pan(f: Frame, dx: number, dy: number, photo: Size, win: Size): Frame {
  return place(f.x + dx, f.y + dy, f.scale, photo, win);
}

/** 1 means the photo just fills the window. */
export function zoomOf(f: Frame, photo: Size, win: Size): number {
  return f.scale / coverScale(photo, win);
}

/** Zooms around a point of the window, which keeps showing the same spot of the photo. */
export function zoomTo(f: Frame, zoom: number, at: { x: number; y: number }, photo: Size, win: Size): Frame {
  const scale = coverScale(photo, win) * clamp(zoom, 1, MAX_ZOOM);
  const k = scale / f.scale;
  return place(at.x - (at.x - f.x) * k, at.y - (at.y - f.y) * k, scale, photo, win);
}

/** The part of the photo seen in the window, in photo pixels. */
export function visibleRect(f: Frame, win: Size): { x: number; y: number; w: number; h: number } {
  return { x: -f.x / f.scale, y: -f.y / f.scale, w: win.w / f.scale, h: win.h / f.scale };
}

/** The size to save the visible part at: as detailed as the photo is, within reason. */
export function outputSize(f: Frame, win: Size): Size {
  const density = clamp(1 / f.scale, 1, MAX_DENSITY);
  return { w: Math.round(win.w * density), h: Math.round(win.h * density) };
}
