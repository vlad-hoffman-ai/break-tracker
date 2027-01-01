import type { AccentId, Background, FontId } from './look';

export type BreakKind = 15 | 30;

export interface BreakRecord {
  id: string;
  kind: BreakKind;
  /** Epoch ms. */
  startedAt: number;
  /** Epoch ms; null while the break is running. */
  endedAt: number | null;
}

export interface Settings {
  /** 0..1 */
  volume: number;
  soundOn: boolean;
  alwaysOnTop: boolean;
  font: FontId;
  accent: AccentId;
  background: Background;
}

export interface AppState {
  records: BreakRecord[];
  settings: Settings;
}

export const DEFAULT_STATE: AppState = Object.freeze({
  records: Object.freeze([]) as unknown as BreakRecord[],
  settings: Object.freeze({
    volume: 0.7, soundOn: true, alwaysOnTop: true, font: 'poster', accent: 'red', background: 'default',
  } satisfies Settings),
});
