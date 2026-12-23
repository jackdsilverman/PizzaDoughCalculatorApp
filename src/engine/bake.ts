import { FOLD_INTERVAL_MINUTES } from './schedule';
import { backSchedule, parseDuration, plannedMinutes } from './timeline';
import type { Step } from './types';

const MINUTE = 60_000;

/** Stretch-and-fold sets when a step doesn't say. */
export const FOLD_SETS = 4;
export { FOLD_INTERVAL_MINUTES };

/** How many stretch-and-fold sets a step asks for. */
export const foldSets = (s: Step) => s.sets ?? FOLD_SETS;

/**
 * A bake in progress. Times are epoch milliseconds so the object survives JSON storage.
 * `steps` is a snapshot of the directions when the bake started, so changing the calculator
 * afterwards does not change a bake that is already under way.
 */
export interface Bake {
  id: string;
  /** e.g. "2 × NY, sourdough". */
  label: string;
  steps: Step[];
  /** When the user wants the first pizza out of the oven. */
  eatAt: number;
  /** Index into `steps` of the step being worked on. Never an `overlapsPrevious` step. */
  current: number;
  currentStartedAt: number;
  /** Stretch-and-fold sets done in the current step. */
  foldsDone: number;
  lastFoldAt?: number;
  /** When the dough actually went into the fridge. */
  coldStartedAt?: number;
  /** Set once the last step is marked done. */
  finishedAt?: number;
}

export interface PlannedStep {
  index: number;
  step: Step;
  start: number;
  end: number;
}

export interface BakeReminder {
  /** Stable key, e.g. "step-4" or "fold-2". */
  key: string;
  at: number;
  title: string;
  body: string;
}

export const isColdFerment = (s: Step) => s.title === 'Cold ferment';
export const isFolds = (s: Step) => s.title === 'Stretch and folds';

/** Steps the user works through one by one (preheating runs alongside and is only a reminder). */
export function trackedSteps(steps: Step[]): number[] {
  return steps.flatMap((s, i) => (s.overlapsPrevious ? [] : [i]));
}

export function startBake(steps: Step[], eatAt: Date, label: string, now: Date): Bake {
  return {
    id: String(now.getTime()),
    label,
    steps,
    eatAt: eatAt.getTime(),
    current: trackedSteps(steps)[0] ?? 0,
    currentStartedAt: now.getTime(),
    foldsDone: 0,
  };
}

/**
 * Clock times for the current and remaining steps, worked forwards from when the current step
 * actually started. The cold ferment stretches to keep the plan on track for `eatAt`: it lasts
 * at least its shortest time, and ends when the back-scheduled plan says to take the dough out.
 */
export function planBake(bake: Bake): PlannedStep[] {
  const { steps } = bake;
  const back = backSchedule(steps, new Date(bake.eatAt));
  const out: PlannedStep[] = [];
  let cursor = bake.currentStartedAt;
  for (let i = bake.current; i < steps.length; i++) {
    const step = steps[i]!;
    if (step.overlapsPrevious) continue;
    let end: number;
    if (isColdFerment(step) && step.duration) {
      const shortest = cursor + parseDuration(step.duration).min * MINUTE;
      end = Math.max(shortest, back.steps[i]!.end.getTime());
    } else {
      end = cursor + plannedMinutes(step) * MINUTE;
    }
    out.push({ index: i, step, start: cursor, end });
    cursor = end;
  }
  // Overlapping steps (preheat) end when the step after them starts.
  for (let i = bake.current + 1; i < steps.length; i++) {
    const step = steps[i]!;
    if (!step.overlapsPrevious) continue;
    const next = out.find((p) => p.index > i);
    if (!next) continue;
    out.push({ index: i, step, start: next.start - plannedMinutes(step) * MINUTE, end: next.start });
  }
  return out.sort((a, b) => a.index - b.index);
}

/** When the next stretch-and-fold set is due, or undefined once all sets are done. */
export function nextFoldAt(bake: Bake): number | undefined {
  if (bake.foldsDone >= foldSets(bake.steps[bake.current]!)) return undefined;
  if (bake.foldsDone === 0) return bake.currentStartedAt;
  return (bake.lastFoldAt ?? bake.currentStartedAt) + FOLD_INTERVAL_MINUTES * MINUTE;
}

/** Moves on to the next tracked step, or finishes the bake after the last one. */
export function advanceBake(bake: Bake, now: Date): Bake {
  const tracked = trackedSteps(bake.steps);
  const pos = tracked.indexOf(bake.current);
  const next = tracked[pos + 1];
  if (next === undefined) return { ...bake, finishedAt: now.getTime() };
  return {
    ...bake,
    current: next,
    currentStartedAt: now.getTime(),
    foldsDone: 0,
    lastFoldAt: undefined,
    coldStartedAt: isColdFerment(bake.steps[next]!) ? now.getTime() : bake.coldStartedAt,
  };
}

export function recordFold(bake: Bake, now: Date): Bake {
  const sets = foldSets(bake.steps[bake.current]!);
  return { ...bake, foldsDone: Math.min(sets, bake.foldsDone + 1), lastFoldAt: now.getTime() };
}

const firstSentence = (text: string) => text.split(/(?<=\.)\s/)[0] ?? text;

/** Phone reminders still to come for a bake: each step, each fold set and the use-the-dough nudge. */
export function bakeReminders(bake: Bake, now: Date): BakeReminder[] {
  if (bake.finishedAt) return [];
  const plan = planBake(bake);
  const reminders: BakeReminder[] = [];

  for (const p of plan) {
    if (p.index === bake.current) continue;
    reminders.push({
      key: `step-${p.index}`,
      at: p.start,
      title: p.step.title,
      body: firstSentence(p.step.detail),
    });
  }

  const current = bake.steps[bake.current]!;
  if (isFolds(current)) {
    const first = nextFoldAt(bake);
    const sets = foldSets(current);
    if (first !== undefined) {
      for (let set = bake.foldsDone; set < sets; set++) {
        reminders.push({
          key: `fold-${set + 1}`,
          at: first + (set - bake.foldsDone) * FOLD_INTERVAL_MINUTES * MINUTE,
          title: `Stretch and fold, set ${set + 1} of ${sets}`,
          body: 'Wet your hands, lift each side of the dough and fold it over the middle.',
        });
      }
    }
  }

  const coldIndex = bake.steps.findIndex(isColdFerment);
  const cold = bake.steps[coldIndex];
  if (cold?.duration && bake.current <= coldIndex) {
    const coldPlan = plan.find((p) => p.index === coldIndex);
    const coldStart = bake.coldStartedAt ?? coldPlan?.start;
    if (coldStart !== undefined) {
      const longest = parseDuration(cold.duration).max;
      const days = Math.round(longest / 1440);
      reminders.push({
        key: 'use-dough',
        at: coldStart + longest * MINUTE,
        title: 'Time to use your dough',
        body: `It has been in the fridge for ${days} ${days === 1 ? 'day' : 'days'}. Bake it today for the best flavour and texture.`,
      });
    }
  }

  return reminders.filter((r) => r.at > now.getTime()).sort((a, b) => a.at - b.at);
}

/** What the lock screen / Dynamic Island timer shows. Times are epoch milliseconds. */
export interface LiveTimer {
  title: string;
  progress: string;
  next: string;
  start: number;
  end: number;
}

/**
 * The countdown to show outside the app for the step in progress, or null when there is none.
 * The cold ferment gets none: iOS ends Live Activities after about 8 hours, far short of a
 * multi-day ferment, so reminders cover it and the timer comes back for the warm-up.
 */
export function liveTimerFor(bake: Bake): LiveTimer | null {
  if (bake.finishedAt) return null;
  const step = bake.steps[bake.current]!;
  if (isColdFerment(step) || !step.duration) return null;
  const tracked = trackedSteps(bake.steps);
  const pos = tracked.indexOf(bake.current);
  const following = tracked[pos + 1];
  const plan = planBake(bake);
  const current = plan.find((p) => p.index === bake.current)!;
  const progress = `Step ${pos + 1} of ${tracked.length}`;
  const next = following === undefined ? 'Last step' : `Next: ${bake.steps[following]!.title}`;

  if (isFolds(step)) {
    const due = nextFoldAt(bake);
    const sets = foldSets(step);
    if (due !== undefined && bake.foldsDone > 0) {
      return {
        title: `Stretch and fold, set ${bake.foldsDone + 1} of ${sets}`,
        progress,
        next,
        start: bake.lastFoldAt ?? bake.currentStartedAt,
        end: due,
      };
    }
    if (due === undefined) {
      return { title: 'Rest after the folds', progress, next, start: bake.lastFoldAt ?? bake.currentStartedAt, end: current.end };
    }
  }
  return { title: step.title, progress, next, start: current.start, end: current.end };
}
