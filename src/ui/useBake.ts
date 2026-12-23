import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { bakeReminders, type Bake } from '../engine';
import { syncLiveActivity } from './liveActivity';
import { syncReminders } from './notifications';

const KEY = 'activeBake.v1';

/** The bake in progress, kept on the phone so it survives closing the app. */
export function useBake() {
  const [bake, setBakeState] = useState<Bake | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Bake) : null;
        setBakeState(saved);
        syncLiveActivity(saved).catch(() => {});
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const setBake = useCallback((next: Bake | null) => {
    setBakeState(next);
    (next ? AsyncStorage.setItem(KEY, JSON.stringify(next)) : AsyncStorage.removeItem(KEY)).catch(() => {});
    syncReminders(next ? bakeReminders(next, new Date()) : []).catch(() => {});
    syncLiveActivity(next).catch(() => {});
  }, []);

  return { bake, setBake, loaded };
}
