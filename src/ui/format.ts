import { durationMs } from '../core/session';
import type { BreakRecord } from '../core/types';

/** Wall-clock time, 'HH:MM'. */
export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** One line of today's list, e.g. "15 мин · 13:30–13:47 · перебор 2 мин". */
export function journalLine(r: BreakRecord): string {
  const head = `${r.kind} мин · ${formatTime(r.startedAt)}–${r.endedAt === null ? '…' : formatTime(r.endedAt)}`;
  if (r.endedAt === null) return head;
  const overMs = r.endedAt - r.startedAt - durationMs(r.kind);
  if (overMs < 30_000) return head;
  return `${head} · перебор ${Math.max(1, Math.round(overMs / 60_000))} мин`;
}
