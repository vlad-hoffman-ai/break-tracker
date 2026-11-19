/**
 * The app's notion of "now". In a dev build `?speed=60` makes a minute pass
 * in a second so a whole break can be checked by hand; production is real time.
 */
const base = Date.now();
const speed = import.meta.env.DEV
  ? Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1)
  : 1;

export function now(): number {
  return speed === 1 ? Date.now() : base + (Date.now() - base) * speed;
}
