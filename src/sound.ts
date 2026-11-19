import type { AlertKind } from './core/alerts';

/**
 * Draft sounds, synthesized. The design stage replaces these with real audio;
 * playSound is the only thing the rest of the app knows about.
 */
type Note = { freq: number; at: number; dur: number };

const TUNES: Record<AlertKind, Note[]> = {
  warn: [{ freq: 660, at: 0, dur: 0.4 }],
  end: [0, 1.8].flatMap((t) => [
    { freq: 523.25, at: t, dur: 0.45 },
    { freq: 659.25, at: t + 0.45, dur: 0.45 },
    { freq: 783.99, at: t + 0.9, dur: 0.75 },
  ]),
  remind: [
    { freq: 880, at: 0, dur: 0.2 },
    { freq: 880, at: 0.35, dur: 0.25 },
  ],
};

let ctx: AudioContext | null = null;
let pending: { kind: AlertKind; volume: number } | null = null;

function play(c: AudioContext, kind: AlertKind, volume: number): void {
  const t0 = c.currentTime + 0.03;
  for (const n of TUNES[kind]) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = n.freq;
    // Short fade in and out so notes do not click.
    gain.gain.setValueAtTime(0, t0 + n.at);
    gain.gain.linearRampToValueAtTime(volume * 0.5, t0 + n.at + 0.02);
    gain.gain.linearRampToValueAtTime(0, t0 + n.at + n.dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.05);
  }
}

export function playSound(kind: AlertKind, volume: number): void {
  ctx ??= new AudioContext();
  if (ctx.state === 'running') {
    play(ctx, kind, volume);
    return;
  }
  // Browsers keep audio locked until the user interacts; remember the latest
  // sound and play it the moment the lock opens.
  pending = { kind, volume };
  void ctx.resume().then(flushPending, () => {});
}

function flushPending(): void {
  if (ctx?.state === 'running' && pending) {
    const p = pending;
    pending = null;
    play(ctx, p.kind, p.volume);
  }
}

/** Call from a user gesture so later timer-driven sounds are allowed. */
export function unlockSound(): void {
  ctx ??= new AudioContext();
  void ctx.resume().then(flushPending, () => {});
}
