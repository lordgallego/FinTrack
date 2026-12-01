import { isNativeApp } from './otaUpdater';

const CHANNEL_ID = 'gastotaka-reminders';
const ENABLED_STORAGE_KEY = 'gastotaka_mobile_notifs_enabled';
const ONBOARDING_SENT_KEY = 'gastotaka_mobile_notif_onboarding_v1';

export const NOTIFICATION_IDS = {
  ONBOARDING: 1001,
  BUDGET_ALERT_AM: 2001, // 9:00 AM daily
  BUDGET_ALERT_PM: 2002, // 3:00 PM daily
  DAILY_REMINDER: 3001, // 8:00 PM daily
  TEST: 9001,
} as const;

export const NOTIFICATION_COPY = {
  onboarding: {
    title: 'Welcome to GastoTaka!',
    body: 'Ready to stop wondering where your sweldo went?',
  },
  budgetAlert: {
    title: 'Budget Alert',
    body: 'Hoy tama na ka gasto! Nepo baby yarn?',
  },
  dailyReminder: {
    title: 'Daily Reminder',
    body: 'May gin-gasto ka subong? Gastador ka gd ya!',
  },
} as const;

export function getMobileNotificationsEnabled(): boolean {
  try {
    const val = localStorage.getItem(ENABLED_STORAGE_KEY);
    if (val === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

function saveMobileNotificationsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

async function ensureChannel(): Promise<void> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'GastoTaka Alerts & Reminders',
      description: 'Onboarding welcome, budget alerts (9 AM & 3 PM), and daily spending reminders',
      importance: 4, // HIGH: sound + heads-up banner
      visibility: 1, // PUBLIC
      vibration: true,
    });
  } catch {
    // Ignore if platform does not require channels
  }
}

async function ensureNotificationPermission(): Promise<boolean> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const current = await LocalNotifications.checkPermissions();
  if (current.display === 'granted') return true;
  if (current.display === 'denied') return false;

  const requested = await LocalNotifications.requestPermissions();
  return requested.display === 'granted';
}

async function scheduleRecurringAlerts(): Promise<void> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');

  // Clear existing recurring IDs first so schedules never duplicate across launches
  await LocalNotifications.cancel({
    notifications: [
      { id: NOTIFICATION_IDS.BUDGET_ALERT_AM },
      { id: NOTIFICATION_IDS.BUDGET_ALERT_PM },
      { id: NOTIFICATION_IDS.DAILY_REMINDER },
    ],
  }).catch(() => {});

  await LocalNotifications.schedule({
    notifications: [
      {
        id: NOTIFICATION_IDS.BUDGET_ALERT_AM,
        title: NOTIFICATION_COPY.budgetAlert.title,
        body: NOTIFICATION_COPY.budgetAlert.body,
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_gastotaka',
        iconColor: '#10b981',
        schedule: {
          on: { hour: 9, minute: 0 },
          repeats: true,
          allowWhileIdle: true,
        },
      },
      {
        id: NOTIFICATION_IDS.BUDGET_ALERT_PM,
        title: NOTIFICATION_COPY.budgetAlert.title,
        body: NOTIFICATION_COPY.budgetAlert.body,
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_gastotaka',
        iconColor: '#10b981',
        schedule: {
          on: { hour: 15, minute: 0 },
          repeats: true,
          allowWhileIdle: true,
        },
      },
      {
        id: NOTIFICATION_IDS.DAILY_REMINDER,
        title: NOTIFICATION_COPY.dailyReminder.title,
        body: NOTIFICATION_COPY.dailyReminder.body,
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_gastotaka',
        iconColor: '#10b981',
        schedule: {
          on: { hour: 20, minute: 0 },
          repeats: true,
          allowWhileIdle: true,
        },
      },
    ],
  });
}

/**
 * Initializes mobile-only native Android notifications (100% no-op on web):
 * - Requests Android 13+ notification permission if needed
 * - Sends the one-time Onboarding notification on first native launch
 * - Schedules Budget Alerts (9:00 AM & 3:00 PM) and Daily Reminder (8:00 PM)
 */
export async function initializeMobileNotifications(): Promise<void> {
  if (!isNativeApp()) return;
  if (!getMobileNotificationsEnabled()) return;

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return;

    await ensureChannel();
    await scheduleRecurringAlerts();

    // One-time onboarding notification shortly after first native launch
    let onboardingSent = false;
    try {
      onboardingSent = localStorage.getItem(ONBOARDING_SENT_KEY) === '1';
    } catch {
      onboardingSent = false;
    }

    if (!onboardingSent) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.schedule({
        notifications: [
          {
            id: NOTIFICATION_IDS.ONBOARDING,
            title: NOTIFICATION_COPY.onboarding.title,
            body: NOTIFICATION_COPY.onboarding.body,
            channelId: CHANNEL_ID,
            smallIcon: 'ic_stat_gastotaka',
            iconColor: '#10b981',
            schedule: {
              at: new Date(Date.now() + 4000),
              allowWhileIdle: true,
            },
          },
        ],
      });

      try {
        localStorage.setItem(ONBOARDING_SENT_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
  } catch {
    // Non-fatal: never interrupt app startup if notification scheduling fails
  }
}

export async function toggleMobileNotifications(
  enabled: boolean
): Promise<{ enabled: boolean; message: string }> {
  if (!isNativeApp()) {
    return { enabled: false, message: 'Notifications are available on the Android app only.' };
  }

  saveMobileNotificationsEnabled(enabled);

  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');

    if (!enabled) {
      await LocalNotifications.cancel({
        notifications: [
          { id: NOTIFICATION_IDS.BUDGET_ALERT_AM },
          { id: NOTIFICATION_IDS.BUDGET_ALERT_PM },
          { id: NOTIFICATION_IDS.DAILY_REMINDER },
        ],
      }).catch(() => {});
      return { enabled: false, message: 'Mobile alerts paused.' };
    }

    const granted = await ensureNotificationPermission();
    if (!granted) {
      saveMobileNotificationsEnabled(false);
      return {
        enabled: false,
        message: 'Enable notifications for GastoTaka in Android Settings first.',
      };
    }

    await ensureChannel();
    await scheduleRecurringAlerts();
    return {
      enabled: true,
      message: 'Mobile alerts active (9 AM, 3 PM & 8 PM daily).',
    };
  } catch {
    return {
      enabled: false,
      message: 'Could not update notification schedule right now.',
    };
  }
}

export async function sendTestMobileNotification(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isNativeApp()) {
    return { ok: false, message: 'Test notifications work on the Android app only.' };
  }

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      return {
        ok: false,
        message: 'Notification permission denied. Enable it in Android Settings.',
      };
    }

    await ensureChannel();
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.schedule({
      notifications: [
        {
          id: NOTIFICATION_IDS.TEST,
          title: NOTIFICATION_COPY.budgetAlert.title,
          body: NOTIFICATION_COPY.budgetAlert.body,
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_gastotaka',
          iconColor: '#10b981',
          schedule: {
            at: new Date(Date.now() + 2000),
            allowWhileIdle: true,
          },
        },
      ],
    });
    return { ok: true, message: 'Test notification will appear in 2 seconds!' };
  } catch {
    return { ok: false, message: 'Unable to send test notification.' };
  }
}
