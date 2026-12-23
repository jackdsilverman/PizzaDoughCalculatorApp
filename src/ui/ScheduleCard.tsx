import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Timeline } from '../engine';
import { Card } from './components';
import { useTheme } from './theme';
import { addDays, dayDiff, formatClock, formatDay, formatSpan, formatWhen, startOfDay } from './time';

const DAYS_AHEAD = 8;
const STEP_MINUTES = 15;

export function ScheduleCard({
  eatAt,
  onChange,
  now,
  timeline,
  earliest,
  coldFerment,
}: {
  eatAt: Date;
  onChange: (d: Date) => void;
  now: Date;
  timeline: Timeline;
  earliest: Date;
  coldFerment: boolean;
}) {
  const t = useTheme();
  const tooSoon = eatAt.getTime() < earliest.getTime();
  const today = startOfDay(now);
  const selectedDay = dayDiff(eatAt, now);

  const pickDay = (offset: number) => {
    const d = addDays(today, offset);
    d.setHours(eatAt.getHours(), eatAt.getMinutes());
    onChange(d);
  };
  const nudge = (minutes: number) => onChange(new Date(eatAt.getTime() + minutes * 60_000));

  const first = timeline.steps[0]!;
  const window = timeline.latestStartAt.getTime() - timeline.startAt.getTime() >= 30 * 60_000;

  return (
    <Card title="Schedule">
      <Text style={[s.label, { color: t.muted }]}>Pizza ready</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
        {Array.from({ length: DAYS_AHEAD }, (_, i) => {
          const selected = i === selectedDay;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => pickDay(i)}
              style={[s.day, { backgroundColor: selected ? t.accent : t.chip }]}
            >
              <Text style={[s.dayText, { color: selected ? t.accentText : t.text }]}>{formatDay(addDays(today, i), now)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={s.timeRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Earlier" onPress={() => nudge(-STEP_MINUTES)} style={[s.stepBtn, { backgroundColor: t.chip }]}>
          <Text style={[s.stepBtnText, { color: t.accent }]}>−</Text>
        </Pressable>
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={[s.time, { color: t.text }]}>{formatClock(eatAt)}</Text>
          {selectedDay >= DAYS_AHEAD || selectedDay < 0 ? (
            <Text style={[s.small, { color: t.muted }]}>{formatDay(eatAt, now)}</Text>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Later" onPress={() => nudge(STEP_MINUTES)} style={[s.stepBtn, { backgroundColor: t.chip }]}>
          <Text style={[s.stepBtnText, { color: t.accent }]}>+</Text>
        </Pressable>
      </View>

      {tooSoon ? (
        <View style={[s.notice, { backgroundColor: t.warnBg }]}>
          <Text style={{ color: t.warnText }}>
            That's too soon for this dough. The earliest it can be ready is {formatWhen(earliest, now)}.
            {coldFerment ? ' Or turn off cold ferment for a same-day dough.' : ''}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => onChange(earliest)}>
            <Text style={[s.link, { color: t.warnText }]}>Use {formatWhen(earliest, now)}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[s.notice, { backgroundColor: t.chip }]}>
          <Text style={[s.small, { color: t.muted }]}>Start by</Text>
          <Text style={[s.startBy, { color: t.text }]}>{formatWhen(timeline.startAt, now)}</Text>
          <Text style={[s.small, { color: t.muted }]}>
            {first.title}
            {window ? `, any time until ${formatWhen(timeline.latestStartAt, now)}` : ''}. Total{' '}
            {formatSpan((eatAt.getTime() - timeline.startAt.getTime()) / 60_000)}.
          </Text>
          {timeline.flexMinutes > 0 && (
            <Text style={[s.small, { color: t.muted }]}>
              Planned with the shortest cold ferment. Starting up to {formatSpan(timeline.flexMinutes)} earlier also works.
            </Text>
          )}
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 15 },
  days: { gap: 8 },
  day: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  dayText: { fontSize: 15, fontWeight: '600' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 24, fontWeight: '700' },
  time: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  notice: { borderRadius: 10, padding: 12, gap: 4 },
  startBy: { fontSize: 20, fontWeight: '800' },
  small: { fontSize: 14, lineHeight: 20 },
  link: { fontSize: 15, fontWeight: '700', paddingTop: 4 },
});
