import { describe, expect, it } from 'vitest';
import {
  advanceBake,
  bakeReminders,
  backSchedule,
  calculateDough,
  FOLD_INTERVAL_MINUTES,
  FOLD_SETS,
  inchesToCm,
  liveTimerFor,
  nextFoldAt,
  planBake,
  recordFold,
  startBake,
  trackedSteps,
  type Bake,
} from './index';

const MIN = 60_000;
const at = (iso: string) => new Date(iso);
const steps = (leavening: 'yeast' | 'sourdough', coldFerment: boolean) =>
  calculateDough({ style: 'ny', leavening, diameterCm: inchesToCm(16), count: 2, coldFerment }).steps;

/** Taps "Done" until the bake reaches the step with this title. */
function advanceTo(bake: Bake, title: string, now: Date): Bake {
  let b = bake;
  while (b.steps[b.current]!.title !== title) b = advanceBake(b, now);
  return b;
}

describe('bake tracking', () => {
  it('skips preheat when moving between steps', () => {
    const s = steps('yeast', true);
    const tracked = trackedSteps(s).map((i) => s[i]!.title);
    expect(tracked).not.toContain('Preheat');
    expect(tracked.at(-1)).toBe('Stretch, top and bake');
  });

  it('started on time, the plan matches the back-schedule', () => {
    const s = steps('yeast', true);
    const eatAt = at('2026-12-26T19:00:00');
    const back = backSchedule(s, eatAt);
    const bake = startBake(s, eatAt, 'test', back.startAt);
    const plan = planBake(bake);
    expect(plan.at(-1)!.end).toBe(eatAt.getTime());
    const preheat = plan.find((p) => p.step.title === 'Preheat')!;
    const bakeStep = plan.find((p) => p.step.title === 'Stretch, top and bake')!;
    expect(preheat.end).toBe(bakeStep.start);
  });

  it('a cold ferment absorbs an early start so the pizza is still ready on time', () => {
    const s = steps('yeast', true);
    const eatAt = at('2026-12-26T19:00:00');
    const back = backSchedule(s, eatAt);
    const early = new Date(back.startAt.getTime() - 20 * 60 * MIN);
    const plan = planBake(startBake(s, eatAt, 'test', early));
    expect(plan.at(-1)!.end).toBe(eatAt.getTime());
  });

  it('a late start pushes the pizza back, because the shortest cold ferment is already planned', () => {
    const s = steps('yeast', true);
    const eatAt = at('2026-12-26T19:00:00');
    const back = backSchedule(s, eatAt);
    const late = new Date(back.startAt.getTime() + 3 * 60 * MIN);
    const plan = planBake(startBake(s, eatAt, 'test', late));
    expect(plan.at(-1)!.end).toBe(eatAt.getTime() + 3 * 60 * MIN);
  });

  it('same-day dough runs forwards from when you actually start', () => {
    const s = steps('yeast', false);
    const eatAt = at('2026-12-26T19:00:00');
    const back = backSchedule(s, eatAt);
    const late = new Date(back.startAt.getTime() + 60 * MIN);
    const plan = planBake(startBake(s, eatAt, 'test', late));
    expect(plan.at(-1)!.end).toBe(eatAt.getTime() + 60 * MIN);
  });

  it('finishes after the last step', () => {
    const s = steps('yeast', false);
    const now = at('2026-12-26T10:00:00');
    let b = startBake(s, at('2026-12-26T19:00:00'), 'test', now);
    for (let i = 0; i < 20 && !b.finishedAt; i++) b = advanceBake(b, now);
    expect(b.finishedAt).toBe(now.getTime());
    expect(bakeReminders(b, now)).toEqual([]);
  });
});

describe('fold sets', () => {
  it('the counter and reminders use the number of sets the recipe asks for', () => {
    const s = calculateDough({ style: 'ny', leavening: 'sourdough', diameterCm: inchesToCm(16), count: 2, foldSets: 6 }).steps;
    const t0 = at('2026-12-23T08:00:00');
    let bake = advanceTo(startBake(s, at('2026-12-26T19:00:00'), 'test', t0), 'Stretch and folds', t0);
    const folds = bakeReminders(bake, new Date(t0.getTime() - 1)).filter((r) => r.key.startsWith('fold-'));
    expect(folds).toHaveLength(6);
    expect(folds.at(-1)!.title).toBe('Stretch and fold, set 6 of 6');
    for (let i = 0; i < 6; i++) bake = recordFold(bake, t0);
    expect(nextFoldAt(bake)).toBeUndefined();
  });
});

describe('reminders', () => {
  it('reminds about every upcoming step, but not the one in progress', () => {
    const s = steps('yeast', true);
    const now = at('2026-12-23T18:00:00');
    const bake = startBake(s, at('2026-12-26T19:00:00'), 'test', now);
    const keys = bakeReminders(bake, now).map((r) => r.title);
    expect(keys).not.toContain('Mix');
    expect(keys).toEqual(expect.arrayContaining(['Knead', 'Divide and ball', 'Warm up', 'Preheat', 'Stretch, top and bake']));
  });

  it('reminds you to use the dough when the longest cold ferment is up', () => {
    const s = steps('yeast', true); // NY yeast: 1–3 days
    const now = at('2026-12-23T18:00:00');
    let bake = startBake(s, at('2026-12-30T19:00:00'), 'test', now);
    const fridge = at('2026-12-23T19:00:00');
    bake = advanceTo(bake, 'Cold ferment', fridge);
    const use = bakeReminders(bake, fridge).find((r) => r.key === 'use-dough')!;
    expect(use.at).toBe(fridge.getTime() + 3 * 24 * 60 * MIN);
    expect(use.body).toContain('3 days');

    // Once the dough is out of the fridge the nudge is gone.
    const out = advanceBake(bake, at('2026-12-25T15:00:00'));
    expect(bakeReminders(out, at('2026-12-25T15:00:00')).some((r) => r.key === 'use-dough')).toBe(false);
  });

  it('schedules each stretch-and-fold set and moves them when you do one late', () => {
    const s = steps('sourdough', true);
    const t0 = at('2026-12-23T08:00:00');
    let bake = advanceTo(startBake(s, at('2026-12-26T19:00:00'), 'test', t0), 'Stretch and folds', t0);
    expect(nextFoldAt(bake)).toBe(t0.getTime());

    const late = new Date(t0.getTime() + 10 * MIN);
    bake = recordFold(bake, late);
    const folds = bakeReminders(bake, late).filter((r) => r.key.startsWith('fold-'));
    expect(folds).toHaveLength(FOLD_SETS - 1);
    expect(folds[0]!.at).toBe(late.getTime() + FOLD_INTERVAL_MINUTES * MIN);
    expect(folds[0]!.title).toBe(`Stretch and fold, set 2 of ${FOLD_SETS}`);
  });
});

describe('lock screen timer', () => {
  const t0 = at('2026-12-23T08:00:00');
  const eatAt = at('2026-12-26T19:00:00');

  it('counts down the step in progress', () => {
    const bake = startBake(steps('yeast', true), eatAt, 'test', t0);
    const timer = liveTimerFor(bake)!;
    expect(timer.title).toBe('Mix');
    expect(timer.progress).toBe('Step 1 of 7');
    expect(timer.next).toBe('Next: Knead');
    expect(timer.start).toBe(t0.getTime());
    expect(timer.end).toBe(t0.getTime() + 2 * MIN);
  });

  it('is hidden during the cold ferment and back for the warm-up', () => {
    const bake = advanceTo(startBake(steps('yeast', true), eatAt, 'test', t0), 'Cold ferment', t0);
    expect(liveTimerFor(bake)).toBeNull();
    const warm = advanceBake(bake, at('2026-12-26T15:00:00'));
    expect(liveTimerFor(warm)!.title).toBe('Warm up');
  });

  it('counts down to the next stretch-and-fold set', () => {
    let bake = advanceTo(startBake(steps('sourdough', true), eatAt, 'test', t0), 'Stretch and folds', t0);
    bake = recordFold(bake, t0);
    const timer = liveTimerFor(bake)!;
    expect(timer.title).toBe('Stretch and fold, set 2 of 4');
    expect(timer.end).toBe(t0.getTime() + FOLD_INTERVAL_MINUTES * MIN);
  });

  it('goes away when the bake is done', () => {
    let bake = startBake(steps('yeast', false), eatAt, 'test', t0);
    for (let i = 0; i < 20 && !bake.finishedAt; i++) bake = advanceBake(bake, t0);
    expect(liveTimerFor(bake)).toBeNull();
  });
});
