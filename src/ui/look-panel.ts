import { ACCENTS, FONTS, textOn, type AccentId, type Background, type FontId } from '../core/look';
import type { Settings } from '../core/types';
import { loadPhoto, savePhoto, type Photo } from '../photo';
import { CROPPER, mountCropper } from './cropper';
import { stillBreak, stillReady } from './poster';

export const LOOK = `
  <section class="panel look" data-el="look" hidden>
    <header class="bar">
      <button class="icon" data-el="lookBack" aria-label="Назад к настройкам"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
      <span class="title">Оформление</span>
      <button class="icon" data-close aria-label="Закрыть">✕</button></header>
    <div class="minis" data-el="minis" aria-hidden="true"></div>
    <div class="photos" role="radiogroup" aria-label="Фото">
      <button role="radio" class="thumb" data-background="default" aria-label="Стандартное фото" title="Стандартное фото"></button>
      <button role="radio" class="thumb own" data-background="custom" aria-label="Моё фото" title="Моё фото"></button>
      <button class="upload" data-el="upload">Загрузить своё фото</button>
      <input type="file" accept="image/*" data-el="file" hidden />
    </div>
    <p class="note" data-el="photoError" role="alert" hidden></p>
    <div class="fonts" role="radiogroup" aria-label="Шрифт">${FONTS.map((f) => `
      <button role="radio" data-font="${f.id}"><b>12:15</b><span>${f.name}</span></button>`).join('')}
    </div>
    <div class="accents" role="radiogroup" aria-label="Цвет">${ACCENTS.map((a) => `
      <button role="radio" data-accent="${a.id}" style="background:${a.color}" aria-label="${a.name}" title="${a.name}"></button>`).join('')}
    </div>
  </section>${CROPPER}`;

type LookPatch = Partial<Pick<Settings, 'font' | 'accent' | 'background'>>;

/** Wires the panel up and returns a function that dresses the whole app according to the settings. */
export function mountLook(root: HTMLElement, onChange: (patch: LookPatch) => void): (s: Settings) => void {
  const el = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-el="${name}"]`)!;
  const panel = el('look');
  const options = (attr: string) => [...panel.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)];
  const backgrounds = options('background');
  const fonts = options('font');
  const accents = options('accent');
  const own = panel.querySelector<HTMLElement>('.own')!;
  const file = el<HTMLInputElement>('file');
  const error = el('photoError');
  const placePhoto = mountCropper(root);
  // Set on <html>, where the stylesheet derives the other shades and sizes from them.
  const theme = document.documentElement;

  for (const screen of [stillReady(), stillBreak()]) {
    const mini = document.createElement('div');
    mini.className = 'mini';
    mini.innerHTML = '<div class="shade"></div><div class="rule"></div>';
    mini.append(screen);
    el('minis').append(mini);
  }

  let photo: Photo | null = null;
  let photoUrl = '';
  function usePhoto(next: Photo | null): void {
    photo = next;
    URL.revokeObjectURL(photoUrl);
    photoUrl = next ? URL.createObjectURL(toBlob(next.data)) : '';
    own.hidden = !next;
    own.style.backgroundImage = next ? `url("${photoUrl}")` : '';
  }
  usePhoto(loadPhoto());

  for (const b of backgrounds) b.addEventListener('click', () => onChange({ background: b.dataset.background as Background }));
  for (const b of fonts) b.addEventListener('click', () => onChange({ font: b.dataset.font as FontId }));
  for (const b of accents) b.addEventListener('click', () => onChange({ accent: b.dataset.accent as AccentId }));

  function complain(text: string): void {
    error.textContent = text;
    error.hidden = !text;
  }
  el('upload').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const picked = file.files?.[0];
    // Otherwise picking the same file again would not count as a change.
    file.value = '';
    if (!picked) return;
    complain('');
    let placed: Photo | null;
    try {
      placed = await placePhoto(picked);
    } catch {
      complain(/\.hei[cf]$/i.test(picked.name)
        ? 'Фото в формате HEIC не открыть. Сохраните его как JPG и загрузите снова.'
        : 'Этот файл не открыть. Подойдёт фото в JPG, PNG или WebP.');
      return;
    }
    if (!placed) return;
    if (!savePhoto(placed)) {
      complain('Фото не сохранилось: на диске не хватает места.');
      return;
    }
    usePhoto(placed);
    onChange({ background: 'custom' });
  });

  let shown: Settings | null = null;
  return (s) => {
    if (s === shown) return;
    shown = s;
    // The photo may be gone although the setting still points to it.
    const custom = s.background === 'custom' && photo !== null;
    const accent = ACCENTS.find((a) => a.id === s.accent)!.color;
    theme.dataset.font = s.font;
    theme.style.setProperty('--accent', accent);
    theme.style.setProperty('--on-accent', textOn(accent));
    theme.style.setProperty('--dim', String(custom ? photo!.dim : 0));
    if (custom) theme.style.setProperty('--photo', `url("${photoUrl}")`);
    else theme.style.removeProperty('--photo');

    const check = (b: HTMLElement, on: boolean) => b.setAttribute('aria-checked', String(on));
    for (const b of backgrounds) check(b, (b.dataset.background === 'custom') === custom);
    for (const b of fonts) check(b, b.dataset.font === s.font);
    for (const b of accents) check(b, b.dataset.accent === s.accent);
  };
}

function toBlob(dataUrl: string): Blob {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: 'image/jpeg' });
}
