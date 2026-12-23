import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  advanceBake,
  backSchedule,
  earliestEatAt,
  foldSets,
  isColdFerment,
  isFolds,
  nextFoldAt,
  planBake,
  recordFold,
  startBake,
  trackedSteps,
  type Bake,
  type Step,
} from '../engine';
import { Card } from './components';
import { ensureReminderPermission, type ReminderPermission } from './notifications';
import { ScheduleCard } from './ScheduleCard';
import { useTheme, type Theme } from './theme';
import { addDays, formatCountdown, formatWhen, useNow } from './time';
import type { Dough } from './useDough';

const DEFAULT_EAT_HOUR = 19;

/** 7 PM on the first day the dough can be ready by then. */
function defaultEatAt(steps: Step[], now: Date): Date {
  const earliest = earliestEatAt(steps, now);
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), DEFAULT_EAT_HOUR);
  while (d < earliest) d = addDays(d, 1);
  return d;
}

export function SchedulerScreen({
  dough,
  bake,
  setBake,
  bottomInset,
}: {
  dough: Dough;
  bake: Bake | null;
  setBake: (b: Bake | null) => void;
  bottomInset: number;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, setPermission] = useState<ReminderPermission | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  // Jump back to the top when a bake starts, moves to the next step or ends.
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [bake?.id, bake?.current, bake?.finishedAt]);

  const begin = async (eatAt: Date) => {
    setPermission(await ensureReminderPermission().catch(() => 'denied' as const));
    setBake(startBake(dough.result.steps, eatAt, dough.label, new Date()));
  };

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={[s.content, { paddingTop: insets.top + 12, paddingBottom: bottomInset + 24 }]}
    >
      <Text style={[s.title, { color: t.text }]}>Schedule</Text>
      {bake ? (
        <ActiveBake bake={bake} setBake={setBake} permission={permission} />
      ) : (
        <PlanBake dough={dough} onStart={begin} />
      )}
    </ScrollView>
  );
}

function PlanBake({ dough, onStart }: { dough: Dough; onStart: (eatAt: Date) => void }) {
  const t = useTheme();
  const now = useNow();
  // null = not picked yet; use 7 PM on the first day that works.
  const [chosenEatAt, setChosenEatAt] = useState<Date | null>(null);
  const { steps } = dough.result;
  const eatAt = chosenEatAt ?? defaultEatAt(steps, now);
  const timeline = useMemo(() => backSchedule(steps, eatAt), [steps, eatAt.getTime()]);
  const earliest = earliestEatAt(steps, now);
  const onTime = eatAt >= earliest;
  const early = timeline.startAt.getTime() - now.getTime() > 30 * 60_000;

  return (
    <>
      <Text style={[s.sub, { color: t.muted }]}>{dough.label}</Text>
      <ScheduleCard
        eatAt={eatAt}
        onChange={setChosenEatAt}
        now={now}
        timeline={timeline}
        earliest={earliest}
        coldFerment={dough.coldFerment}
      />

      <Card title="Plan">
        {timeline.steps.map((step, i) => (
          <View key={step.title} style={s.step}>
            <View style={[s.stepNum, { backgroundColor: t.chip }]}>
              <Text style={[s.stepNumText, { color: t.accent }]}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={s.stepHeader}>
                <Text style={[s.stepTitle, { color: t.text, flex: 1 }]}>{step.title}</Text>
                {step.duration && <Text style={[s.meta, { color: t.accent }]}>{step.duration}</Text>}
              </View>
              {onTime && (
                <Text style={[s.when, { color: t.muted }]}>
                  {formatWhen(step.start, now)}
                  {step.overlapsPrevious ? ' (while the dough rests)' : ''}
                </Text>
              )}
            </View>
          </View>
        ))}
      </Card>

      <Card title="Ready to start?">
        <Text style={[s.body, { color: t.muted }]}>
          Tap start when you begin the first step. The app keeps a timer for each step and sends a reminder when the next
          one is due{dough.coldFerment ? ', plus a nudge if the dough has been in the fridge too long' : ''}.
        </Text>
        {early && onTime && (
          <Text style={[s.body, { color: t.muted }]}>
            The plan says to start {formatWhen(timeline.startAt, now)}.
            {dough.coldFerment
              ? ' Starting now is fine: the dough will just spend longer in the fridge.'
              : ' Starting now means the pizza will be ready early.'}
          </Text>
        )}
        <PrimaryButton label="Start now" onPress={() => onStart(eatAt)} disabled={!onTime} />
      </Card>
    </>
  );
}

function ActiveBake({
  bake,
  setBake,
  permission,
}: {
  bake: Bake;
  setBake: (b: Bake | null) => void;
  permission: ReminderPermission | null;
}) {
  const t = useTheme();
  const now = useNow(1000);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const plan = useMemo(() => planBake(bake), [bake]);

  if (bake.finishedAt) {
    return (
      <Card title="Enjoy your pizza">
        <Text style={[s.body, { color: t.muted }]}>{bake.label}. All steps done.</Text>
        <PrimaryButton label="Plan another bake" onPress={() => setBake(null)} />
      </Card>
    );
  }

  const tracked = trackedSteps(bake.steps);
  const position = tracked.indexOf(bake.current) + 1;
  const step = bake.steps[bake.current]!;
  const current = plan.find((p) => p.index === bake.current)!;
  const isLast = position === tracked.length;
  const readyAt = plan.at(-1)!.end;
  const upcoming = plan.filter((p) => p.index !== bake.current);
  const late = readyAt - bake.eatAt > 5 * 60_000;

  return (
    <>
      <Text style={[s.sub, { color: t.muted }]}>{bake.label}</Text>
      {permission === 'denied' && (
        <View style={[s.notice, { backgroundColor: t.warnBg }]}>
          <Text style={{ color: t.warnText }}>
            Notifications are off for this app, so reminders won't pop up. You can turn them on in your phone's Settings.
          </Text>
        </View>
      )}
      {permission === 'unsupported' && (
        <View style={[s.notice, { backgroundColor: t.chip }]}>
          <Text style={{ color: t.muted }}>Reminders only work in the phone app. Timers still run here.</Text>
        </View>
      )}

      <Card
        title={`Step ${position} of ${tracked.length}`}
        right={<Text style={[s.meta, { color: t.muted }]}>Since {formatWhen(new Date(bake.currentStartedAt), now)}</Text>}
      >
        <Text style={[s.nowTitle, { color: t.text }]}>{step.title}</Text>
        <Text style={[s.body, { color: t.muted }]}>{step.detail}</Text>
        {isFolds(step) ? (
          <FoldTimer bake={bake} setBake={setBake} now={now} t={t} />
        ) : isColdFerment(step) ? (
          <>
            <Timer
              label="Take it out"
              target={current.end}
              now={now}
              detail={`at ${formatWhen(new Date(current.end), now)}`}
              t={t}
            />
            {step.duration && (
              <Text style={[s.body, { color: t.muted }]}>
                It keeps for {step.duration} in the fridge. If it's still there at the end of that, you'll get a reminder
                to use it.
              </Text>
            )}
          </>
        ) : step.duration ? (
          <Timer label={`About ${step.duration}`} target={current.end} now={now} t={t} />
        ) : null}
        <PrimaryButton
          label={isLast ? 'Done, all baked' : `Done, next: ${bake.steps[tracked[position]!]!.title}`}
          onPress={() => setBake(advanceBake(bake, new Date()))}
        />
      </Card>

      <Card title="Coming up" right={<Text style={[s.meta, { color: late ? t.warnText : t.muted }]}>Ready {formatWhen(new Date(readyAt), now)}</Text>}>
        {late && (
          <Text style={[s.body, { color: t.muted }]}>
            Running about {formatCountdown(readyAt - bake.eatAt)} behind your planned {formatWhen(new Date(bake.eatAt), now)}.
          </Text>
        )}
        {upcoming.map((p) => (
          <View key={p.index} style={[s.row, { borderBottomColor: t.border }]}>
            <Text style={[s.stepTitle, { color: t.text, flex: 1 }]}>{p.step.title}</Text>
            <Text style={[s.when, { color: t.muted }]}>{formatWhen(new Date(p.start), now)}</Text>
          </View>
        ))}
        {upcoming.length === 0 && <Text style={[s.body, { color: t.muted }]}>This is the last step.</Text>}
      </Card>

      <Pressable
        accessibilityRole="button"
        onPress={() => (confirmCancel ? setBake(null) : setConfirmCancel(true))}
        style={s.cancel}
      >
        <Text style={[s.link, { color: confirmCancel ? t.warnText : t.muted }]}>
          {confirmCancel ? 'Tap again to cancel this bake and its reminders' : 'Cancel bake'}
        </Text>
      </Pressable>
    </>
  );
}

function FoldTimer({ bake, setBake, now, t }: { bake: Bake; setBake: (b: Bake) => void; now: Date; t: Theme }) {
  const due = nextFoldAt(bake);
  const total = foldSets(bake.steps[bake.current]!);
  if (due === undefined) {
    return (
      <View style={[s.timer, { backgroundColor: t.chip }]}>
        <Text style={[s.timerLabel, { color: t.muted }]}>All {total} sets done</Text>
        <Text style={[s.body, { color: t.muted }]}>Let the dough rest until it looks smooth and a little puffy.</Text>
      </View>
    );
  }
  const set = bake.foldsDone + 1;
  const left = due - now.getTime();
  return (
    <View style={[s.timer, { backgroundColor: t.chip }]}>
      <Text style={[s.timerLabel, { color: t.muted }]}>
        Set {set} of {total}
      </Text>
      <Text style={[s.timerValue, { color: left <= 0 ? t.accent : t.text }]}>{left <= 0 ? 'Now' : formatCountdown(left)}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => setBake(recordFold(bake, new Date()))}
        style={[s.secondary, { borderColor: t.accent }]}
      >
        <Text style={[s.secondaryText, { color: t.accent }]}>Did set {set}</Text>
      </Pressable>
    </View>
  );
}

function Timer({ label, target, now, detail, t }: { label: string; target: number; now: Date; detail?: string; t: Theme }) {
  const left = target - now.getTime();
  return (
    <View style={[s.timer, { backgroundColor: t.chip }]}>
      <Text style={[s.timerLabel, { color: t.muted }]}>
        {label}
        {detail ? ` ${detail}` : ''}
      </Text>
      <Text style={[s.timerValue, { color: left <= 0 ? t.accent : t.text }]}>
        {left <= 0 ? `Time's up${left < -60_000 ? ` (${formatCountdown(-left)} ago)` : ''}` : formatCountdown(left)}
      </Text>
    </View>
  );
}

function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.primary, { backgroundColor: t.accent, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={[s.primaryText, { color: t.accentText }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 15, marginTop: -8 },
  meta: { fontSize: 14, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontWeight: '800' },
  stepHeader: { flexDirection: 'row', gap: 8, alignItems: 'baseline' },
  stepTitle: { fontSize: 16, fontWeight: '600' },
  when: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  nowTitle: { fontSize: 22, fontWeight: '800' },
  timer: { borderRadius: 12, padding: 14, gap: 6, alignItems: 'center' },
  timerLabel: { fontSize: 14, fontWeight: '600' },
  timerValue: { fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  notice: { borderRadius: 10, padding: 12 },
  primary: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '700' },
  secondary: { borderRadius: 10, borderWidth: 1.5, paddingVertical: 8, paddingHorizontal: 18 },
  secondaryText: { fontSize: 15, fontWeight: '700' },
  link: { fontSize: 15, fontWeight: '600' },
  cancel: { alignItems: 'center', paddingVertical: 8 },
});
