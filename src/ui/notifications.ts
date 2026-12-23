import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { BakeReminder } from '../engine';

const CHANNEL = 'bake-reminders';
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  // Show reminders as banners even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export type ReminderPermission = 'granted' | 'denied' | 'unsupported';

/** Asks for permission to show reminders (only prompts the first time). */
export async function ensureReminderPermission(): Promise<ReminderPermission> {
  if (!supported) return 'unsupported';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Dough reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'denied';
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? 'granted' : 'denied';
}

/**
 * Replaces every scheduled reminder with `reminders`. The app only schedules bake reminders,
 * so clearing them all is safe and keeps the phone in step with the bake after each change.
 */
export async function syncReminders(reminders: BakeReminder[]): Promise<void> {
  if (!supported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;
  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.key,
      content: { title: r.title, body: r.body, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}),
      },
    });
  }
}
