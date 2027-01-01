import { initialFrame, MAX_ZOOM, outputSize, pan, visibleRect, zoomOf, zoomTo, type Frame, type Size } from '../core/crop';
import { headlineDim } from '../core/look';
import type { Photo } from '../photo';
import { stillReady } from './poster';

export const CROPPER = `
  <section class="crop" data-el="crop" hidden>
    <img data-el="cropPhoto" alt="" draggable="false" />
    <div class="shade"></div>
    <div class="rule"></div>
    <div class="crop-bar">
      <p>Двигайте фото, колёсико приближает</p>
      <input type="range" min="1" max="${MAX_ZOOM}" step="0.01" data-el="cropZoom" aria-label="Приближение" />
      <div><button data-el="cropCancel">Отмена</button><button data-el="cropDone">Поставить фото</button></div>
    </div>
  </section>`;

/** The title and the time sit in the top part of the window, where the photo has to be dark enough. */
const HEADLINE_SHARE = 0.45;
const JPEG_QUALITY = 0.88;

/**
 * Lets her place a photo right under the real screen: what she sees is what gets saved.
 * Resolves to null when she backs out; rejects when the file is not a picture we can read.
 */
export function mountCropper(root: HTMLElement): (file: File) => Promise<Photo | null> {
  const el = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-el="${name}"]`)!;
  const crop = el('crop');
  const img = el<HTMLImageElement>('cropPhoto');
  const zoom = el<HTMLInputElement>('cropZoom');
  crop.querySelector('.rule')!.after(stillReady());

  let photo: Size = { w: 1, h: 1 };
  let win: Size = { w: 1, h: 1 };
  let frame: Frame = { x: 0, y: 0, scale: 1 };
  let brightness: (f: Frame) => number = () => 0;
  let dim = 0;

  function show(next: Frame): void {
    frame = next;
    img.style.transform = `translate(${frame.x}px, ${frame.y}px) scale(${frame.scale})`;
    zoom.value = String(zoomOf(frame, photo, win));
    dim = headlineDim(brightness(frame));
    crop.style.setProperty('--dim', String(dim));
  }

  // Not movementX: on a scaled Windows display it may be counted in other pixels.
  let grabbed = { x: 0, y: 0 };
  crop.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.crop-bar')) return;
    grabbed = { x: e.clientX, y: e.clientY };
    crop.setPointerCapture(e.pointerId);
    crop.classList.add('dragging');
  });
  crop.addEventListener('pointermove', (e) => {
    if (!crop.hasPointerCapture(e.pointerId)) return;
    show(pan(frame, e.clientX - grabbed.x, e.clientY - grabbed.y, photo, win));
    grabbed = { x: e.clientX, y: e.clientY };
  });
  crop.addEventListener('lostpointercapture', () => crop.classList.remove('dragging'));
  crop.addEventListener('wheel', (e) => {
    e.preventDefault();
    const box = crop.getBoundingClientRect();
    const at = { x: e.clientX - box.left, y: e.clientY - box.top };
    show(zoomTo(frame, zoomOf(frame, photo, win) * Math.exp(-e.deltaY * 0.0015), at, photo, win));
  }, { passive: false });
  zoom.addEventListener('input', () => {
    show(zoomTo(frame, Number(zoom.value), { x: win.w / 2, y: win.h / 2 }, photo, win));
  });

  return async (file) => {
    const url = URL.createObjectURL(file);
    try {
      img.src = url;
      // Also settles the EXIF rotation: the natural size is that of the upright photo.
      await img.decode();
      photo = { w: img.naturalWidth, h: img.naturalHeight };
      if (!photo.w || !photo.h) throw new Error('picture without a size');
      crop.hidden = false;
      win = { w: crop.clientWidth, h: crop.clientHeight };
      brightness = brightnessProbe(img, photo, win);
      show(initialFrame(photo, win));
      const accepted = await new Promise<boolean>((resolve) => {
        el('cropDone').onclick = () => resolve(true);
        el('cropCancel').onclick = () => resolve(false);
      });
      return accepted ? { data: render(img, frame, win), dim } : null;
    } finally {
      crop.hidden = true;
      img.removeAttribute('src');
      URL.revokeObjectURL(url);
    }
  };
}

function canvas(size: Size): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = size.w;
  c.height = size.h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

/** Cuts the visible part out of the original file, so zooming in keeps all the detail there is. */
function render(img: HTMLImageElement, frame: Frame, win: Size): string {
  const r = visibleRect(frame, win);
  const out = outputSize(frame, win);
  const ctx = canvas(out);
  // JPEG has no transparency; see-through parts would turn black anyway, this matches the app.
  ctx.fillStyle = '#0d0d0e';
  ctx.fillRect(0, 0, out.w, out.h);
  ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, out.w, out.h);
  return ctx.canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/** Measures how bright (0..1) the photo is behind the headline, on a small copy to keep dragging smooth. */
function brightnessProbe(img: HTMLImageElement, photo: Size, win: Size): (f: Frame) => number {
  const k = Math.min(1, 200 / Math.max(photo.w, photo.h));
  const w = Math.max(1, Math.round(photo.w * k));
  const h = Math.max(1, Math.round(photo.h * k));
  const ctx = canvas({ w, h });
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return (f) => {
    const r = visibleRect(f, win);
    const from = { x: Math.floor((r.x / photo.w) * w), y: Math.floor((r.y / photo.h) * h) };
    const to = {
      x: Math.min(w, Math.max(from.x + 1, Math.ceil(((r.x + r.w) / photo.w) * w))),
      y: Math.min(h, Math.max(from.y + 1, Math.ceil(((r.y + r.h * HEADLINE_SHARE) / photo.h) * h))),
    };
    let sum = 0;
    let n = 0;
    for (let y = from.y; y < to.y; y++) {
      for (let x = from.x; x < to.x; x++) {
        const i = (y * w + x) * 4;
        sum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * (data[i + 3] / 255);
        n++;
      }
    }
    return n ? sum / n / 255 : 0;
  };
}
