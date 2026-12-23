const FIVE_MIN = 5 * 60_000;

/** Rounds down to 5 minutes so times read like something you'd put in a calendar. */
const tidy = (d: Date) => new Date(Math.floor(d.getTime() / FIVE_MIN) * FIVE_MIN);

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export function dayDiff(a: Date, b: Date): number {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86_400_000);
}

export function formatClock(d: Date): string {
  return tidy(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "Today", "Tomorrow" or "Sat 26". */
export function formatDay(d: Date, now: Date): string {
  const diff = dayDiff(d, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.getDate()}`;
}

/** "Today 7:00 PM", "Thu 26 3:00 AM". */
export function formatWhen(d: Date, now: Date): string {
  return `${formatDay(tidy(d), now)} ${formatClock(d)}`;
}

export function formatSpan(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.round((minutes - days * 1440) / 60);
  if (days === 0) return `${hours} h`;
  return hours === 0 ? `${days} ${days === 1 ? 'day' : 'days'}` : `${days} d ${hours} h`;
}
