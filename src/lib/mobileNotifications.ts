import { isNativeApp } from './otaUpdater';

const CHANNEL_ID = 'gastotaka-reminders';
const ONBOARDING_SENT_KEY = 'gastotaka_mobile_notif_onboarding_v1';
const SPEND_ALERT_PREFIX = 'gastotaka_spend_alert_5k_';

export const DAILY_SPEND_ALERT_THRESHOLD = 5000;

export const NOTIFICATION_IDS = {
  ONBOARDING: 1001,
  DAILY_NOON_REMINDER: 3012, // 12:00 PM (Noon) daily
  BUDGET_THRESHOLD_BASE: 4000, // Dynamic IDs 4001..4999 per account
} as const;

const LEGACY_NOTIFICATION_IDS = [2001, 2002, 3001, 9001, 9002, 9003];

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

function hashAccountToNotifId(accountName: string): number {
  let hash = 0;
  const clean = accountName.trim().toLowerCase();
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 999;
  }
  return NOTIFICATION_IDS.BUDGET_THRESHOLD_BASE + 1 + hash;
}

function pruneOldSpendAlertKeys(todayKey: string): void {
  try {
    const keepPrefix = `${SPEND_ALERT_PREFIX}${todayKey}_`;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(SPEND_ALERT_PREFIX) && !k.startsWith(keepPrefix)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage cleanup errors
  }
}

async function ensureChannel(): Promise<void> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'GastoTaka Alerts & Reminders',
      description: 'Onboarding welcome, 12 noon daily reminder, and >₱5,000 daily spend alerts',
      importance: 4, // HIGH: sound + heads-up banner
      visibility: 1, // PUBLIC
      vibration: true,
    });
  } catch {
    // Ignore if platform does not require channels
  }
}

async function ensureNotificationPermission(requestIfPrompt: boolean): Promise<boolean> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const current = await LocalNotifications.checkPermissions();
  if (current.display === 'granted') return true;
  if (!requestIfPrompt || current.display === 'denied') return false;

  const requested = await LocalNotifications.requestPermissions();
  return requested.display === 'granted';
}

/**
 * Initializes mobile-only native Android notifications (100% no-op on web):
 * - Wipes all previously scheduled pending notifications (including old 9 AM, 3 PM, 8 PM, & test IDs)
 * - Schedules ONLY the single Daily Reminder once per day at 12:00 PM (Noon)
 * - Sends the one-time Onboarding notification on first native launch
 *
 * Budget Alert ("Hoy tama na ka gasto! Nepo baby yarn?") is NOT scheduled on a timer;
 * it fires dynamically via checkAndTriggerDailySpendAlert() only when an account exceeds ₱5,000 spent today.
 */
export async function initializeMobileNotifications(): Promise<void> {
  if (!isNativeApp()) return;

  try {
    const granted = await ensureNotificationPermission(true);
    if (!granted) return;

    await ensureChannel();
    const { LocalNotifications } = await import('@capacitor/local-notifications');

    // 1. Delete ALL currently scheduled notifications first so old 9 AM / 3 PM / 8 PM schedules are gone
    try {
      const pending = await LocalNotifications.getPending();
      const idsToCancel = new Set<number>(LEGACY_NOTIFICATION_IDS);
      for (const n of pending?.notifications || []) {
        if (typeof n?.id === 'number') {
          idsToCancel.add(n.id);
        }
      }
      if (idsToCancel.size > 0) {
        await LocalNotifications.cancel({
          notifications: Array.from(idsToCancel).map((id) => ({ id })),
        }).catch(() => {});
      }
    } catch {
      await LocalNotifications.cancel({
        notifications: LEGACY_NOTIFICATION_IDS.map((id) => ({ id })),
      }).catch(() => {});
    }

    // 2. Schedule ONLY the single daily reminder at 12:00 noon
    await LocalNotifications.schedule({
      notifications: [
        {
          id: NOTIFICATION_IDS.DAILY_NOON_REMINDER,
          title: NOTIFICATION_COPY.dailyReminder.title,
          body: NOTIFICATION_COPY.dailyReminder.body,
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_gastotaka',
          iconColor: '#10b981',
          schedule: {
            on: { hour: 12, minute: 0 },
            repeats: true,
            allowWhileIdle: true,
          },
        },
      ],
    });

    // 3. One-time onboarding notification shortly after first native launch
    let onboardingSent = false;
    try {
      onboardingSent = localStorage.getItem(ONBOARDING_SENT_KEY) === '1';
    } catch {
      onboardingSent = false;
    }

    if (!onboardingSent) {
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

/**
 * Triggers the Budget Alert notification ("Hoy tama na ka gasto! Nepo baby yarn?")
 * ONLY when an account logs strictly more than ₱5,000 spent for the current day
 * (including expenses logged manually, via receipt scanner, or paid recurring bills).
 * Deduplicated to fire at most once per account per workspace per calendar day.
 */
export async function checkAndTriggerDailySpendAlert(params: {
  accountName: string;
  todayTotalSpent: number;
  workspaceKey: string;
  dateKey: string;
}): Promise<void> {
  if (!isNativeApp()) return;
  if (
    !Number.isFinite(params.todayTotalSpent) ||
    params.todayTotalSpent <= DAILY_SPEND_ALERT_THRESHOLD
  ) {
    return;
  }

  const accountSlug = params.accountName.trim().toLowerCase();
  const dedupeKey = `${SPEND_ALERT_PREFIX}${params.dateKey}_${params.workspaceKey}_${accountSlug}`;

  try {
    if (localStorage.getItem(dedupeKey) === '1') {
      return;
    }
    pruneOldSpendAlertKeys(params.dateKey);
  } catch {
    // Proceed even if storage check fails
  }

  try {
    const granted = await ensureNotificationPermission(false);
    if (!granted) return;

    await ensureChannel();
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const cleanAccount = params.accountName.trim();
    const notifId = hashAccountToNotifId(`${params.workspaceKey}:${cleanAccount}`);

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: cleanAccount
            ? `${NOTIFICATION_COPY.budgetAlert.title} · ${cleanAccount}`
            : NOTIFICATION_COPY.budgetAlert.title,
          body: NOTIFICATION_COPY.budgetAlert.body,
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_gastotaka',
          iconColor: '#10b981',
          schedule: {
            at: new Date(Date.now() + 1200),
            allowWhileIdle: true,
          },
        },
      ],
    });

    try {
      localStorage.setItem(dedupeKey, '1');
    } catch {
      // Ignore storage errors
    }
  } catch {
    // Non-fatal
  }
}
