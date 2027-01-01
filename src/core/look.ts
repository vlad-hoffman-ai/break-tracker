/** What she can choose in "Оформление". The first entry of each list is the default. */

export const ACCENTS = [
  { id: 'red', name: 'Красный', color: '#e5261c' },
  { id: 'orange', name: 'Оранжевый', color: '#f2691b' },
  { id: 'amber', name: 'Янтарный', color: '#f5a60a' },
  { id: 'yellow', name: 'Жёлтый', color: '#f7d417' },
  { id: 'lime', name: 'Лайм', color: '#9bd21f' },
  { id: 'green', name: 'Зелёный', color: '#22a04a' },
  { id: 'teal', name: 'Бирюзовый', color: '#0d9f8f' },
  { id: 'sky', name: 'Голубой', color: '#1596d6' },
  { id: 'blue', name: 'Синий', color: '#2f6bff' },
  { id: 'violet', name: 'Фиолетовый', color: '#8049f2' },
  { id: 'magenta', name: 'Пурпурный', color: '#c236d0' },
  { id: 'pink', name: 'Розовый', color: '#f5458a' },
] as const;

export const FONTS = [
  { id: 'poster', name: 'Плакатный' },
  { id: 'soft', name: 'Мягкий' },
  { id: 'narrow', name: 'Узкий' },
] as const;

export const BACKGROUNDS = ['default', 'custom'] as const;

export type AccentId = (typeof ACCENTS)[number]['id'];
export type FontId = (typeof FONTS)[number]['id'];
export type Background = (typeof BACKGROUNDS)[number];

const WHITE = '#ffffff';
const INK = '#0d0d0e';

/** WCAG relative luminance of '#rrggbb'. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White where it can be read, dark on the light accents such as yellow. */
export function textOn(accent: string): string {
  return contrast(WHITE, accent) >= 3 ? WHITE : INK;
}

/**
 * How much to darken a photo, 0..1, given the brightness (0..1) of the part
 * the headline sits on. The type is white, so nothing brighter than half-way is left.
 */
export function headlineDim(brightness: number): number {
  return brightness <= 0.5 ? 0 : 1 - 0.5 / brightness;
}
