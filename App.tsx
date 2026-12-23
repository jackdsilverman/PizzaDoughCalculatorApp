import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalculatorScreen } from './src/ui/CalculatorScreen';
import { SchedulerScreen } from './src/ui/SchedulerScreen';
import { useTheme } from './src/ui/theme';
import { useBake } from './src/ui/useBake';
import { useDough } from './src/ui/useDough';

type Tab = 'dough' | 'schedule';
const TAB_BAR_HEIGHT = 56;

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}

function Main() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const dough = useDough();
  const { bake, setBake } = useBake();
  const [tab, setTab] = useState<Tab>('dough');
  const bottomInset = TAB_BAR_HEIGHT + insets.bottom;
  const baking = bake !== null && !bake.finishedAt;

  return (
    <View style={[s.root, { backgroundColor: t.bg }]}>
      {/* Both tabs stay mounted so each keeps its scroll position and choices. */}
      <View style={[s.screen, tab !== 'dough' && s.hidden]}>
        <CalculatorScreen dough={dough} bottomInset={bottomInset} />
      </View>
      <View style={[s.screen, tab !== 'schedule' && s.hidden]}>
        <SchedulerScreen dough={dough} bake={bake} setBake={setBake} bottomInset={bottomInset} />
      </View>

      <View
        accessibilityRole="tablist"
        style={[s.bar, { paddingBottom: insets.bottom, height: bottomInset, backgroundColor: t.card, borderTopColor: t.border }]}
      >
        {(
          [
            { id: 'dough', label: 'Dough', icon: '◎' },
            { id: 'schedule', label: 'Schedule', icon: '◷' },
          ] as const
        ).map((item) => {
          const selected = tab === item.id;
          const color = selected ? t.accent : t.muted;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              onPress={() => setTab(item.id)}
              style={s.tab}
            >
              <View>
                <Text style={[s.icon, { color }]}>{item.icon}</Text>
                {item.id === 'schedule' && baking && <View style={[s.dot, { backgroundColor: t.accent }]} />}
              </View>
              <Text style={[s.label, { color }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  screen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  hidden: { display: 'none' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 6 },
  icon: { fontSize: 20, lineHeight: 22, textAlign: 'center' },
  label: { fontSize: 12, fontWeight: '600' },
  dot: { position: 'absolute', top: 0, right: -6, width: 8, height: 8, borderRadius: 4 },
});
