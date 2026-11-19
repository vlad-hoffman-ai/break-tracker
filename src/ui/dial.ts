import type { BreakKind } from '../core/types';

/**
 * The scale shows minutes left and sweeps 270°; 0° points straight up.
 * It starts with a short red zone below zero, then runs from 0 (pointing left) up to the full break.
 */
const ZERO_DEG = -90;
const FULL_DEG = 135;
/** How far past zero the red zone reaches, as a share of the break. */
const OVER = 0.2;

/** The angle for `leftMin` minutes left of a `kind`-minute break; negative means overrun. */
function angleFor(leftMin: number, kind: BreakKind): number {
  const left = Math.min(Math.max(leftMin, -kind * OVER), kind);
  return ZERO_DEG + ((FULL_DEG - ZERO_DEG) * left) / kind;
}

/** Where the needle points after `elapsedMin` minutes: it falls from the full break towards zero. */
export function needleAngle(elapsedMin: number, kind: BreakKind): number {
  return angleFor(kind - elapsedMin, kind);
}

/** The tachometer face for one break length. The needle, clock and caption are driven by the caller. */
export function dialSvg(kind: BreakKind): string {
  const point = (left: number, r: number): [number, number] => {
    const a = (angleFor(left, kind) * Math.PI) / 180;
    return [80 + r * Math.sin(a), 80 - r * Math.cos(a)];
  };
  const arc = (from: number, to: number, r: number) => {
    const [x0, y0] = point(from, r);
    const [x1, y1] = point(to, r);
    const large = angleFor(to, kind) - angleFor(from, kind) > 180 ? 1 : 0;
    return `M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  };

  let marks = '';
  // 3 ticks across the red zone, 15 across the break
  for (let i = -3; i <= 15; i++) {
    const left = (kind / 15) * i;
    const major = i % 5 === 0;
    const [x0, y0] = point(left, 67);
    const [x1, y1] = point(left, major ? 56 : 61);
    marks += `<path class="tick${i < 0 ? ' red' : ''}${major ? ' major' : ''}" d="M${x0} ${y0} L${x1} ${y1}"/>`;
    if (major) {
      const [x, y] = point(left, 44);
      marks += `<text class="n${i === 0 ? ' red' : ''}" x="${x}" y="${y}">${Math.round(left)}</text>`;
    }
  }

  return `<svg viewBox="0 0 160 160" aria-hidden="true">
    <path class="scale" d="${arc(0, kind, 66)}"/><path class="zone" d="${arc(-kind * OVER, 0, 64)}"/>${marks}
    <text class="clock" x="80" y="126" data-el="clock"></text>
    <text class="caption" x="80" y="141" data-el="caption"></text>
    <g class="needle" data-el="needle"><path d="M78.2 92 L79.4 20 H80.6 L81.8 92 Z"/></g>
    <circle class="hub" cx="80" cy="80" r="9"/></svg>`;
}
