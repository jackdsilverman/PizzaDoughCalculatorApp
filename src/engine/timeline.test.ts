import { describe, expect, it } from 'vitest';
import { backSchedule, calculateDough, earliestEatAt, inchesToCm, leadTimeMinutes, parseDuration, type Leavening, type PizzaStyle } from './index';

const SIXTEEN = inchesToCm(16);
const at = (iso: string) => new Date(iso);

describe('parseDuration', () => {
  it('reads every duration format the directions use', () => {
    expect(parseDuration('30–60 min')).toEqual({ min: 30, max: 60 });
    expect(parseDuration('4–8 h')).toEqual({ min: 240, max: 480 });
    expect(parseDuration('1.5–2.5 h')).toEqual({ min: 90, max: 150 });
    expect(parseDuration('2–3 days')).toEqual({ min: 2880, max: 4320 });
    expect(parseDuration('60–90 sec')).toEqual({ min: 1, max: 1.5 });
    expect(parseDuration('30 min')).toEqual({ min: 30, max: 30 });
    expect(() => parseDuration('a while')).toThrow();
  });

  it('every step of every recipe has a parseable duration', () => {
    for (const style of ['ny', 'neapolitan', 'newHaven'] as PizzaStyle[])
      for (const leavening of ['yeast', 'sourdough'] as Leavening[])
        for (const coldFerment of [true, false]) {
          const r = calculateDough({ style, leavening, diameterCm: SIXTEEN, count: 2, coldFerment });
          for (const s of r.steps) expect(() => parseDuration(s.duration ?? ''), `${style} ${leavening} ${s.title}`).not.toThrow();
        }
  });
});

describe('backSchedule', () => {
  const sourdough = calculateDough({ style: 'ny', leavening: 'sourdough', diameterCm: SIXTEEN, count: 2 });

  it('works back from the first pizza to feeding the starter', () => {
    const eatAt = at('2026-12-26T19:00:00');
    const t = backSchedule(sourdough.steps, eatAt);
    const step = (title: string) => t.steps.find((s) => s.title === title)!;

    expect(step('Stretch, top and bake').end).toEqual(eatAt);
    expect(step('Stretch, top and bake').start).toEqual(at('2026-12-26T18:52:00'));
    expect(step('Warm up').start).toEqual(at('2026-12-26T14:52:00'));
    // Cold ferment plans for the short end (2 days); starting up to a day earlier also works.
    expect(step('Cold ferment').start).toEqual(at('2026-12-24T14:52:00'));
    expect(t.flexMinutes).toBe(24 * 60);
    expect(step('Feed your starter').start).toEqual(at('2026-12-24T03:04:00'));
    expect(t.startAt).toEqual(step('Feed your starter').start);
    // The starter needs 4–8 h, so feeding as late as 7:04 AM still works.
    expect(t.latestStartAt).toEqual(at('2026-12-24T07:04:00'));
  });

  it('preheats alongside the warm-up without pushing the start earlier', () => {
    const t = backSchedule(sourdough.steps, at('2026-12-26T19:00:00'));
    const preheat = t.steps.find((s) => s.title === 'Preheat')!;
    expect(preheat.end).toEqual(at('2026-12-26T18:52:00'));
    expect(preheat.start).toEqual(at('2026-12-26T17:52:00'));
    expect(leadTimeMinutes(sourdough.steps)).toBe(480 + 60 + 8 + 150 + 10 + 2880 + 240 + 8);
  });

  it('steps are in order and never overlap except the preheat', () => {
    const t = backSchedule(sourdough.steps, at('2026-12-26T19:00:00'));
    const seq = t.steps.filter((s) => !s.overlapsPrevious);
    for (let i = 1; i < seq.length; i++) expect(seq[i]!.start).toEqual(seq[i - 1]!.end);
  });

  it('same-day yeast dough fits in an afternoon', () => {
    const r = calculateDough({ style: 'ny', leavening: 'yeast', diameterCm: SIXTEEN, count: 2, coldFerment: false });
    // Mix 2 + knead 8 + rise 120 + proof 60 + bake 8 minutes.
    expect(leadTimeMinutes(r.steps)).toBe(198);
    expect(backSchedule(r.steps, at('2026-12-26T19:00:00')).flexMinutes).toBe(0);
  });
});

describe('earliestEatAt', () => {
  it('rounds up to the next quarter hour', () => {
    const r = calculateDough({ style: 'ny', leavening: 'yeast', diameterCm: SIXTEEN, count: 2, coldFerment: false });
    expect(earliestEatAt(r.steps, at('2026-12-26T12:00:00'))).toEqual(at('2026-12-26T15:30:00'));
  });
});
