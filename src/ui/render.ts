import { activeRecord, formatClock, todayRecords, view } from '../core/session';
import type { AppState, BreakKind, Settings } from '../core/types';
import { dialSvg, needleAngle } from './dial';
import { formatTime, journalLine } from './format';
import { LOOK, mountLook } from './look-panel';
import { ACTIVE, READY } from './poster';

/** From package.json, filled in by Vite. */
declare const __APP_VERSION__: string;

export interface Handlers {
  onStart(kind: BreakKind): void;
  onFinish(): void;
  onCancel(): void;
  onSettings(patch: Partial<Settings>): void;
  onReset(): void;
}

const DAILY_15 = 4;
const DAILY_30 = 1;

const GEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`;

const TEMPLATE = `
  <div class="shade"></div>
  <div class="rule"></div>
  <div class="stage">
  <section class="ready" data-el="ready">${READY}
  </section>

  <section class="active" data-el="active">${ACTIVE}
  </section>

  <button class="dots" data-el="dots" title="Перерывы за сегодня" aria-label="Перерывы за сегодня"></button>
  </div>
  <button class="gear" data-el="gear" aria-label="Настройки" title="Настройки">${GEAR}</button>

  <section class="panel" data-el="journal" hidden>
    <header class="bar"><span class="title">Сегодня</span>
      <button class="icon" data-close aria-label="Закрыть">✕</button></header>
    <ul data-el="list"></ul>
  </section>

  <section class="panel" data-el="settings" hidden>
    <header class="bar"><span class="title">Настройки</span>
      <button class="icon" data-close aria-label="Закрыть">✕</button></header>
    <button class="row" data-el="openLook"><span>Оформление</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
    <label class="row"><span>Звук</span><input type="checkbox" data-el="soundOn" /></label>
    <label class="row"><span>Громкость</span>
      <input type="range" min="0" max="1" step="0.05" data-el="volume" /></label>
    <label class="row"><span>Поверх всех окон</span><input type="checkbox" data-el="alwaysOnTop" /></label>
    <button class="reset" data-el="reset"></button>
    <p class="version">Версия ${__APP_VERSION__}</p>
  </section>
  ${LOOK}
`;

/** Builds the UI once and returns a function that brings it in line with the state. */
export function mount(root: HTMLElement, h: Handlers): (s: AppState, now: number) => void {
  root.className = 'app';
  root.innerHTML = TEMPLATE;
  const el = <T extends HTMLElement = HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-el="${name}"]`)!;

  const ready = el('ready');
  const active = el('active');
  const kindButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-kind]')];
  const backAt = el('backAt');
  const gauge = el('gauge');
  /** The face is redrawn only when the break length changes; its moving parts are looked up again then. */
  let gaugeKind: BreakKind | null = null;
  let clock!: SVGElement;
  let caption!: SVGElement;
  let needle!: SVGElement;
  const cancel = el('cancel');
  const dots = el('dots');
  const journal = el('journal');
  const list = el('list');
  const settings = el('settings');
  const look = el('look');
  const dress = mountLook(root, (patch) => h.onSettings(patch));
  const soundOn = el<HTMLInputElement>('soundOn');
  const volume = el<HTMLInputElement>('volume');
  const alwaysOnTop = el<HTMLInputElement>('alwaysOnTop');

  const reset = el('reset');
  const RESET_TEXT = 'Сбросить перерывы за сегодня';
  const RESET_CONFIRM_MS = 4000;
  let resetTimer: number | undefined;
  /** Back to the resting state; a second click is only a confirmation while armed. */
  function disarmReset(): void {
    window.clearTimeout(resetTimer);
    reset.textContent = RESET_TEXT;
    delete reset.dataset.armed;
  }
  disarmReset();
  reset.addEventListener('click', () => {
    if (reset.dataset.armed) {
      disarmReset();
      h.onReset();
      settings.hidden = true;
      return;
    }
    // Wiping the day is not undoable, so one stray click must not do it.
    reset.dataset.armed = 'true';
    reset.textContent = 'Точно сбросить? Нажмите ещё раз';
    resetTimer = window.setTimeout(disarmReset, RESET_CONFIRM_MS);
  });

  /** The user's own pick; null means "follow the suggestion". */
  let chosen: BreakKind | null = null;
  let shownKind: BreakKind = 15;
  let last: { s: AppState; now: number } | null = null;
  const redrawNow = () => last && redraw(last.s, last.now);

  for (const b of kindButtons) {
    b.addEventListener('click', () => {
      chosen = Number(b.dataset.kind) as BreakKind;
      redrawNow();
    });
  }
  el('start').addEventListener('click', () => {
    h.onStart(shownKind);
    chosen = null;
  });
  el('finish').addEventListener('click', () => h.onFinish());
  cancel.addEventListener('click', () => h.onCancel());

  el('openLook').addEventListener('click', () => {
    settings.hidden = true;
    look.hidden = false;
  });
  el('lookBack').addEventListener('click', () => {
    look.hidden = true;
    settings.hidden = false;
  });
  dots.addEventListener('click', () => {
    settings.hidden = true;
    journal.hidden = false;
  });
  el('gear').addEventListener('click', () => {
    journal.hidden = true;
    settings.hidden = false;
  });
  for (const b of root.querySelectorAll('[data-close]')) {
    b.addEventListener('click', () => {
      journal.hidden = true;
      settings.hidden = true;
      look.hidden = true;
      disarmReset();
    });
  }
  soundOn.addEventListener('change', () => h.onSettings({ soundOn: soundOn.checked }));
  volume.addEventListener('change', () => h.onSettings({ volume: Number(volume.value) }));
  alwaysOnTop.addEventListener('change', () => h.onSettings({ alwaysOnTop: alwaysOnTop.checked }));

  let dotsKey = '';
  let listKey = '';

  function redraw(s: AppState, now: number): void {
    last = { s, now };
    const v = view(s, now);
    root.dataset.phase = v.phase;
    dress(s.settings);
    ready.hidden = v.phase !== 'ready';
    active.hidden = v.phase === 'ready';

    if (v.phase === 'ready') {
      shownKind = chosen ?? v.kind;
      for (const b of kindButtons) {
        b.setAttribute('aria-checked', String(Number(b.dataset.kind) === shownKind));
      }
    } else {
      const over = v.phase === 'overrun';
      if (gaugeKind !== v.kind) {
        gaugeKind = v.kind;
        gauge.innerHTML = dialSvg(v.kind);
        const part = (name: string) => gauge.querySelector<SVGElement>(`[data-el="${name}"]`)!;
        clock = part('clock');
        caption = part('caption');
        needle = part('needle');
      }
      backAt.textContent = formatTime(v.endsAtMs);
      clock.textContent = over ? `+${formatClock(v.overrunMs, 'down')}` : formatClock(v.remainingMs);
      caption.textContent = over ? 'перебор' : 'осталось';
      const elapsedMin = v.kind * v.progress + v.overrunMs / 60_000;
      needle.style.transform = `rotate(${needleAngle(elapsedMin, v.kind)}deg)`;
      cancel.hidden = !v.canCancel;
    }

    // The break she is on right now is the last filled dot of its kind.
    const live = v.phase === 'ready' ? 0 : v.kind;
    const key = `${v.used15}/${v.used30}/${live}`;
    if (key !== dotsKey) {
      dotsKey = key;
      const dot = (cls: string, used: boolean, now: boolean) =>
        `<i class="dot ${cls}${now ? ' now' : used ? ' used' : ''}"></i>`;
      const small = Array.from({ length: DAILY_15 }, (_, i) => dot('', i < v.used15, live === 15 && i === v.used15 - 1));
      const big = Array.from({ length: DAILY_30 }, (_, i) => dot('big', i < v.used30, live === 30 && i === v.used30 - 1));
      // The long break sits in the middle, the way the day usually goes.
      small.splice(DAILY_15 / 2, 0, ...big);
      const extra = Math.max(0, v.used15 - DAILY_15) + Math.max(0, v.used30 - DAILY_30);
      dots.innerHTML = small.join('') + (extra ? `<span class="extra">+${extra}</span>` : '');
    }

    const today = todayRecords(s, now);
    const running = activeRecord(s);
    if (running && !today.includes(running)) today.push(running);
    const lines = today.map(journalLine);
    const lKey = lines.join('|');
    if (lKey !== listKey || list.childElementCount === 0) {
      listKey = lKey;
      list.replaceChildren(
        ...(lines.length ? lines : ['Сегодня перерывов ещё не было']).map((text) => {
          const li = document.createElement('li');
          li.textContent = text;
          return li;
        }),
      );
      list.classList.toggle('empty', lines.length === 0);
    }

    soundOn.checked = s.settings.soundOn;
    alwaysOnTop.checked = s.settings.alwaysOnTop;
    volume.disabled = !s.settings.soundOn;
    if (document.activeElement !== volume) volume.value = String(s.settings.volume);
  }

  return redraw;
}
