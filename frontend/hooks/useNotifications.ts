import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';

// expo-notifications was removed from Expo Go in SDK 53. 
// We dynamically import it and fall back gracefully so in-app alerts still work.
let Notifications: typeof import('expo-notifications') | null = null;
let notificationsSupported = false;
try {
  Notifications = require('expo-notifications');
  if (Platform.OS !== 'web') {
    Notifications?.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    notificationsSupported = true;
  }
} catch {
  notificationsSupported = false;
}

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  type: 'warning' | 'info' | 'success';
  billId?: string;
}

export function useNotifications() {
  const [permissionStatus, setPermissionStatus] = useState<string>('undetermined');
  const [inAppNotifs, setInAppNotifs] = useState<InAppNotification[]>([]);
  const notifListener = useRef<any>();

  const requestPermissions = useCallback(async () => {
    if (Platform.OS === 'web') {
      if ('Notification' in window) {
        try {
          const result = await (window.Notification as any).requestPermission();
          setPermissionStatus(result);
          return result === 'granted';
        } catch { return false; }
      }
      return false;
    }
    if (!notificationsSupported || !Notifications) return false;
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      if (existingStatus === 'granted') { setPermissionStatus('granted'); return true; }
      const { status } = await Notifications.requestPermissionsAsync();
      setPermissionStatus(status);
      return status === 'granted';
    } catch { return false; }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      if ('Notification' in window) setPermissionStatus((window.Notification as any).permission);
    } else if (notificationsSupported && Notifications) {
      try {
        Notifications.getPermissionsAsync().then(({ status }) => setPermissionStatus(status)).catch(() => {});
        notifListener.current = Notifications.addNotificationReceivedListener(notification => {
          const { title, body } = notification.request.content;
          addInAppNotif({
            id: notification.request.identifier,
            title: title || 'FinSight',
            body: body || '',
            type: 'info',
          });
        });
      } catch {}
    }
    return () => {
      if (notifListener.current && Notifications) {
        try { Notifications.removeNotificationSubscription(notifListener.current); } catch {}
      }
    };
  }, []);

  const addInAppNotif = (notif: InAppNotification) => {
    setInAppNotifs(prev => [notif, ...prev.slice(0, 4)]);
    setTimeout(() => {
      setInAppNotifs(prev => prev.filter(n => n.id !== notif.id));
    }, 5000);
  };

  const dismissNotif = (id: string) => setInAppNotifs(prev => prev.filter(n => n.id !== id));

  const scheduleBillNotification = useCallback(async (
    billName: string,
    amount: number,
    dueDate: string,
    billId: string,
    daysBeforeOptions: number[] = [7, 3, 1, 0]
  ) => {
    const due = new Date(dueDate);
    const now = new Date();

    for (const daysBefore of daysBeforeOptions) {
      const triggerDate = new Date(due);
      triggerDate.setDate(triggerDate.getDate() - daysBefore);
      triggerDate.setHours(9, 0, 0, 0);
      if (triggerDate <= now) continue;

      const title = daysBefore === 0
        ? `⚠️ Bill Due Today: ${billName}`
        : `📅 Bill Due in ${daysBefore} Day${daysBefore !== 1 ? 's' : ''}`;
      const body = `${billName} — $${amount.toFixed(2)} CAD due ${daysBefore === 0 ? 'today' : `on ${dueDate}`}`;

      if (Platform.OS === 'web' && 'Notification' in window && (window.Notification as any).permission === 'granted') {
        const delay = triggerDate.getTime() - now.getTime();
        if (delay < 7 * 24 * 60 * 60 * 1000) {
          window.setTimeout(() => {
            try { new (window.Notification as any)(title, { body, tag: `bill-${billId}-${daysBefore}` }); } catch {}
            addInAppNotif({ id: `${billId}-${daysBefore}`, title, body, type: daysBefore === 0 ? 'warning' : 'info', billId });
          }, delay);
        }
      } else if (Platform.OS !== 'web' && notificationsSupported && Notifications) {
        try {
          await Notifications.scheduleNotificationAsync({
            content: { title, body, data: { billId, daysBefore } },
            trigger: { type: (Notifications as any).SchedulableTriggerInputTypes.DATE, date: triggerDate },
          });
        } catch {}
      }
    }

    // Show immediate in-app banner if due within 3 days
    const daysUntilDue = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntilDue <= 3 && daysUntilDue >= 0) {
      addInAppNotif({
        id: `inapp-${billId}`,
        title: daysUntilDue === 0 ? `⚠️ ${billName} Due Today!` : `📅 ${billName} Due in ${daysUntilDue} Day${daysUntilDue !== 1 ? 's' : ''}`,
        body: `$${amount.toFixed(2)} CAD`,
        type: daysUntilDue === 0 ? 'warning' : 'info',
        billId,
      });
    }
  }, []);

  const cancelBillNotification = useCallback(async (billId: string) => {
    if (Platform.OS !== 'web' && notificationsSupported && Notifications) {
      try {
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        for (const n of scheduled) {
          if ((n.content.data as any)?.billId === billId) {
            await Notifications.cancelScheduledNotificationAsync(n.identifier);
          }
        }
      } catch {}
    }
  }, []);

  const showInAppAlert = useCallback((title: string, body: string, type: 'warning' | 'info' | 'success' = 'info') => {
    addInAppNotif({ id: `alert-${Date.now()}`, title, body, type });
  }, []);

  return { permissionStatus, requestPermissions, inAppNotifs, dismissNotif, scheduleBillNotification, cancelBillNotification, showInAppAlert };
}
