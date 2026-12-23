import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { liveTimerFor, type Bake } from '../engine';
import type { StepTimerProps } from '../live/StepTimerActivity';

type Factory = import('expo-widgets').LiveActivityFactory<StepTimerProps>;

/**
 * Live Activities need the native widget extension, which Expo Go doesn't have. Only load
 * expo-widgets when its native module is there, so the rest of the app still runs in Expo Go.
 */
const supported = Platform.OS === 'ios' && requireOptionalNativeModule('ExpoWidgets') != null;

let factory: Factory | null = null;
function getFactory(): Factory | null {
  if (!supported) return null;
  if (!factory) factory = require('../live/StepTimerActivity').default as Factory;
  return factory;
}

/** Whether this build can show the timer on the lock screen and in the Dynamic Island. */
export const liveActivitiesSupported = supported;

/** Shows, updates or removes the lock-screen / Dynamic Island timer to match the bake. */
export async function syncLiveActivity(bake: Bake | null): Promise<void> {
  const f = getFactory();
  if (!f) return;
  const timer = bake ? liveTimerFor(bake) : null;
  const [first, ...extra] = f.getInstances();
  for (const a of extra) await a.end('immediate');

  if (!timer) {
    await first?.end('immediate');
    return;
  }
  // The system may dim the activity once the countdown is over.
  const stale = new Date(timer.end + 60 * 60_000);
  if (first) await first.update(timer, stale);
  else f.start(timer, undefined, stale);
}
