import type { Alert } from '../core/alerts';
import { createBrowserPlatform } from './browser';
import { createTauriPlatform } from './tauri';

export interface BreakInfo {
  endsAtMs: number;
  /** Alerts still in the future, in time order. */
  schedule: Alert[];
}

/** Everything that depends on the shell the UI runs in. */
export interface Platform {
  /** Tell the shell about the running break (null: none). It calls back via onAlert when sounds are due. */
  setBreak(info: BreakInfo | null): void;
  onAlert(cb: (a: Alert) => void): void;
  setAlwaysOnTop(on: boolean): void;
}

export function getPlatform(now: () => number): Platform {
  return '__TAURI_INTERNALS__' in window ? createTauriPlatform() : createBrowserPlatform(now);
}
