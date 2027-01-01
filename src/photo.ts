/** Her own background: already cropped to the window, kept apart from the state so that stays small. */
export interface Photo {
  /** JPEG data URL. */
  data: string;
  /** How much to darken it under the white type, 0..1. */
  dim: number;
}

const PHOTO_KEY = 'break-tracker/photo/v1';

export function parsePhoto(raw: string | null): Photo | null {
  if (raw === null) return null;
  try {
    const { data, dim } = JSON.parse(raw) as Record<string, unknown>;
    const ok = typeof data === 'string' && data.startsWith('data:image/jpeg;base64,')
      && typeof dim === 'number' && dim >= 0 && dim <= 1;
    return ok ? { data, dim } : null;
  } catch {
    return null;
  }
}

export function loadPhoto(): Photo | null {
  try {
    return parsePhoto(localStorage.getItem(PHOTO_KEY));
  } catch {
    return null;
  }
}

/** False when the photo could not be kept, e.g. the disk is full. */
export function savePhoto(p: Photo): boolean {
  try {
    localStorage.setItem(PHOTO_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
