import { now } from './clock';
import { alertSchedule } from './core/alerts';
import { activeRecord, cancelBreak, durationMs, finishBreak, resetToday, startBreak } from './core/session';
import type { AppState } from './core/types';
import { getPlatform } from './platform';
import { playSound, unlockSound } from './sound';
import { loadState, saveState } from './storage';
import { mount } from './ui/render';

let state = loadState();
const platform = getPlatform(now);

const redraw = mount(document.getElementById('app')!, {
  onStart: (kind) => commit(startBreak(state, kind, now())),
  onFinish: () => commit(finishBreak(state, now())),
  onCancel: () => commit(cancelBreak(state, now())),
  onReset: () => commit(resetToday(state, now())),
  onSettings: (patch) => {
    commit({ ...state, settings: { ...state.settings, ...patch } });
    // Let her hear the level she just picked.
    if (patch.volume !== undefined && state.settings.soundOn) playSound('warn', state.settings.volume);
  },
});

function commit(next: AppState): void {
  if (next === state) return;
  state = next;
  saveState(state);
  syncPlatform();
  redraw(state, now());
}

/** Hands the shell the running break and the sounds that are still ahead. */
function syncPlatform(): void {
  const active = activeRecord(state);
  const t = now();
  platform.setBreak(
    active
      ? {
          endsAtMs: active.startedAt + durationMs(active.kind),
          schedule: alertSchedule(active).filter((a) => a.atMs > t),
        }
      : null,
  );
  platform.setAlwaysOnTop(state.settings.alwaysOnTop);
}

platform.onAlert((a) => {
  if (state.settings.soundOn) playSound(a.kind, state.settings.volume);
  redraw(state, now());
});

document.addEventListener('pointerdown', unlockSound, { once: true });

// Reopened after time already ran out: say so at once instead of waiting for the next reminder.
const active = activeRecord(state);
if (active && now() >= active.startedAt + durationMs(active.kind) && state.settings.soundOn) {
  playSound('end', state.settings.volume);
}

syncPlatform();
redraw(state, now());
setInterval(() => redraw(state, now()), 250);
