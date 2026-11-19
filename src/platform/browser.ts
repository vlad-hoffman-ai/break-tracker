import { dueAlert, type Alert } from '../core/alerts';
import type { BreakInfo, Platform } from './index';

/** Plain-browser stand-in used during development: a page timer watches the schedule. */
export function createBrowserPlatform(now: () => number): Platform {
  let schedule: Alert[] = [];
  let lastCheck = now();
  let listener: (a: Alert) => void = () => {};

  setInterval(() => {
    const t = now();
    const due = dueAlert(schedule, lastCheck, t);
    lastCheck = t;
    if (due) listener(due);
  }, 500);

  return {
    setBreak(info: BreakInfo | null) {
      schedule = info?.schedule ?? [];
      lastCheck = now();
    },
    onAlert(cb) {
      listener = cb;
    },
    setAlwaysOnTop() {},
  };
}
