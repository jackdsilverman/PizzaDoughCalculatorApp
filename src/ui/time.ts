import { useEffect, useState } from 'react';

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

/** The current time, refreshed every `everyMs` (a minute by default). */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** A countdown such as "4:05", "1 h 20 min" or "2 d 3 h". */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  if (totalSec < 3600) {
    const m = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${m}:${String(sec).padStart(2, '0')}`;
  }
  const minutes = Math.round(totalSec / 60);
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  }
  return formatSpan(minutes);
}
