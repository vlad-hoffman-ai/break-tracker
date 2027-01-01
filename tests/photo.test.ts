import { describe, expect, it } from 'vitest';
import { parsePhoto } from '../src/photo';

const photo = { data: 'data:image/jpeg;base64,AAAA', dim: 0.3 };

describe('parsePhoto', () => {
  it('round-trips a saved photo', () => {
    expect(parsePhoto(JSON.stringify(photo))).toEqual(photo);
  });
  it.each([
    ['nothing stored', null],
    ['broken JSON', '{'],
    ['something that is not a picture', JSON.stringify({ ...photo, data: 'https://example.com/x.jpg' })],
    ['a dimming out of range', JSON.stringify({ ...photo, dim: 7 })],
  ])('ignores %s', (_name, raw) => {
    expect(parsePhoto(raw)).toBeNull();
  });
});
