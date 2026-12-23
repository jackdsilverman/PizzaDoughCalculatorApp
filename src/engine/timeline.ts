import type { Step } from './types';

/** A direction step with clock times, worked backwards from when the pizza should be ready. */
export interface TimedStep extends Step {
  start: Date;
  end: Date;
}

export interface Timeline {
  /** When to begin the first step. */
  startAt: Date;
  /** The latest the first step can begin and still be done in time (uses the short end of its range). */
  latestStartAt: Date;
  /** When the first pizza comes out of the oven (the time the user picked). */
  eatAt: Date;
  steps: TimedStep[];
  /** How much earlier the cold ferment could start and still work, in minutes (0 for same-day dough). */
  flexMinutes: number;
}

const UNIT_MINUTES: Record<string, number> = { sec: 1 / 60, min: 1, h: 60, day: 24 * 60, days: 24 * 60 };

/** Parses a step duration such as "30–60 min", "4–8 h", "2–3 days", "60–90 sec" or "30 min" into minutes. */
export function parseDuration(text: string): { min: number; max: number } {
  const m = /^(\d+(?:\.\d+)?)(?:\s*[–-]\s*(\d+(?:\.\d+)?))?\s*(sec|min|h|days?)$/.exec(text.trim());
  if (!m) throw new Error(`Unrecognised duration: "${text}"`);
  const unit = UNIT_MINUTES[m[3]!]!;
  const lo = Number(m[1]) * unit;
  const hi = (m[2] ? Number(m[2]) : Number(m[1])) * unit;
  return { min: lo, max: hi };
}

/**
 * Minutes to plan for a step. Short steps use the long end of their range so there is slack;
 * the cold ferment uses the short end because the dough is happy to sit longer if you start earlier.
 */
export function plannedMinutes(step: Step): number {
  if (!step.duration) return 0;
  const { min, max } = parseDuration(step.duration);
  return step.title === 'Cold ferment' ? min : max;
}

const MINUTE = 60_000;

/**
 * Works backwards from `eatAt` (first pizza out of the oven) to when each step should start.
 * Steps marked `overlapsPrevious` (preheating) end when the next step starts and don't push the
 * rest of the timeline earlier.
 */
export function backSchedule(steps: Step[], eatAt: Date): Timeline {
  const timed: TimedStep[] = new Array(steps.length);
  let cursor = eatAt.getTime();
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i]!;
    const minutes = plannedMinutes(step);
    if (step.overlapsPrevious) {
      // Ends when the following step begins; the cursor stays put for the step before it.
      timed[i] = { ...step, start: new Date(cursor - minutes * MINUTE), end: new Date(cursor) };
      continue;
    }
    const end = cursor;
    cursor -= minutes * MINUTE;
    timed[i] = { ...step, start: new Date(cursor), end: new Date(end) };
  }
  const cold = steps.find((s) => s.title === 'Cold ferment');
  const flex = cold?.duration ? parseDuration(cold.duration) : undefined;
  const first = timed[0]!;
  const firstMin = first.duration ? parseDuration(first.duration).min : 0;
  return {
    startAt: first.start,
    latestStartAt: new Date(first.end.getTime() - firstMin * MINUTE),
    eatAt,
    steps: timed,
    flexMinutes: flex ? flex.max - flex.min : 0,
  };
}

/** Total planned lead time, in minutes, from the first step to the first pizza. */
export function leadTimeMinutes(steps: Step[]): number {
  const t = backSchedule(steps, new Date(0));
  return -t.startAt.getTime() / MINUTE;
}

/**
 * The earliest eating time at or after `now`, rounded up to the next quarter hour.
 * Useful when the chosen time is too soon to make the dough.
 */
export function earliestEatAt(steps: Step[], now: Date): Date {
  const ready = now.getTime() + leadTimeMinutes(steps) * MINUTE;
  const quarter = 15 * MINUTE;
  return new Date(Math.ceil(ready / quarter) * quarter);
}
