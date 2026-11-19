import { activeRecord, formatClock, todayRecords, view } from '../core/session';
import type { AppState, BreakKind, Settings } from '../core/types';
import { journalLine } from './format';

export interface Handlers {
  onStart(kind: BreakKind): void;
  onFinish(): void;
  onCancel(): void;
  onSettings(patch: Partial<Settings>): void;
  onReset(): void;
}

const DAILY_15 = 4;
const DAILY_30 = 1;
const RING_R = 54;
const RING_LEN = 2 * Math.PI * RING_R;

const TEMPLATE = `
  <header class="bar">
    <span class="title">Перерыв</span>
    <button class="icon" data-el="gear" aria-label="Настройки" title="Настройки">⚙</button>
  </header>

  <main class="stage">
    <section class="ready" data-el="ready">
      <div class="kinds" role="radiogroup" aria-label="Длительность">
        <button role="radio" data-kind="15">15 мин</button>
        <button role="radio" data-kind="30">30 мин</button>
      </div>
      <button class="go" data-el="start">Начать<br />перерыв</button>
    </section>

    <section class="active" data-el="active">
      <div class="dial">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle class="track" cx="60" cy="60" r="${RING_R}" />
          <circle class="ring" data-el="ring" cx="60" cy="60" r="${RING_R}"
            stroke-dasharray="${RING_LEN}" transform="rotate(-90 60 60)" />
        </svg>
        <div class="clock" data-el="clock" role="timer"></div>
        <div class="caption" data-el="caption"></div>
      </div>
      <button class="back" data-el="finish">Я вернулась</button>
      <button class="link" data-el="cancel">Отменить</button>
    </section>
  </main>

  <button class="dots" data-el="dots" title="Перерывы за сегодня" aria-label="Перерывы за сегодня"></button>

  <section class="panel" data-el="journal" hidden>
    <header class="bar"><span class="title">Сегодня</span>
      <button class="icon" data-close aria-label="Закрыть">✕</button></header>
    <ul data-el="list"></ul>
  </section>

  <section class="panel" data-el="settings" hidden>
    <header class="bar"><span class="title">Настройки</span>
      <button class="icon" data-close aria-label="Закрыть">✕</button></header>
    <label class="row"><span>Звук</span><input type="checkbox" data-el="soundOn" /></label>
    <label class="row"><span>Громкость</span>
      <input type="range" min="0" max="1" step="0.05" data-el="volume" /></label>
    <label class="row"><span>Поверх всех окон</span><input type="checkbox" data-el="alwaysOnTop" /></label>
    <button class="reset" data-el="reset"></button>
  </section>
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
  const ring = root.querySelector<SVGCircleElement>('[data-el="ring"]')!;
  const clock = el('clock');
  const caption = el('caption');
  const cancel = el('cancel');
  const dots = el('dots');
  const journal = el('journal');
  const list = el('list');
  const settings = el('settings');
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
    ready.hidden = v.phase !== 'ready';
    active.hidden = v.phase === 'ready';

    if (v.phase === 'ready') {
      shownKind = chosen ?? v.kind;
      for (const b of kindButtons) {
        b.setAttribute('aria-checked', String(Number(b.dataset.kind) === shownKind));
      }
    } else {
      const over = v.phase === 'overrun';
      clock.textContent = over ? `+${formatClock(v.overrunMs, 'down')}` : formatClock(v.remainingMs);
      caption.textContent = over ? 'перебор' : `из ${v.kind} мин`;
      // The ring empties as the break is used up.
      ring.style.strokeDashoffset = String(RING_LEN * v.progress);
      cancel.hidden = !v.canCancel;
    }

    const key = `${v.used15}/${v.used30}`;
    if (key !== dotsKey) {
      dotsKey = key;
      const dot = (cls: string, used: boolean) => `<i class="dot ${cls}${used ? ' used' : ''}"></i>`;
      const small = Array.from({ length: DAILY_15 }, (_, i) => dot('', i < v.used15));
      const big = Array.from({ length: DAILY_30 }, (_, i) => dot('big', i < v.used30));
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
