/** A working day runs from 05:00 to 05:00 local time, so a shift past midnight stays whole. */
const DAY_START_HOUR = 5;

export function dayKey(ms: number): string {
  const d = new Date(ms);
  d.setHours(d.getHours() - DAY_START_HOUR);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
