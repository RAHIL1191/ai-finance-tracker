import { useState, useEffect, useRef, useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  type: 'warning' | 'info' | 'success';
  billId?: string;
}

// Configure notification handler (show alerts + play sounds)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function useNotifications() {
  const [permissionStatus, setPermissionStatus] = useState<string>('undetermined');
  const [inAppNotifs, setInAppNotifs] = useState<InAppNotification[]>([]);
  const notifListener = useRef<any>();

  const requestPermissions = useCallback(async () => {
    if (Platform.OS === 'web') {
      // Web push notifications via Notification API
      if ('Notification' in window) {
        try {
          const result = await Notification.requestPermission();
          setPermissionStatus(result);
          return result === 'granted';
        } catch {
          return false;
        }
      }
      return false;
    }
    // Native
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    if (existingStatus === 'granted') {
      setPermissionStatus('granted');
      return true;
    }
    const { status } = await Notifications.requestPermissionsAsync();
    setPermissionStatus(status);
    return status === 'granted';
  }, []);

  useEffect(() => {
    // Check current permission status
    if (Platform.OS === 'web') {
      if ('Notification' in window) {
        setPermissionStatus(Notification.permission);
      }
    } else {
      Notifications.getPermissionsAsync().then(({ status }) => setPermissionStatus(status));
    }
    // Listen for received notifications (in-app)
    notifListener.current = Notifications.addNotificationReceivedListener(notification => {
      const { title, body } = notification.request.content;
      addInAppNotif({
        id: notification.request.identifier,
        title: title || 'FinSight',
        body: body || '',
        type: 'info',
      });
    });
    return () => {
      if (notifListener.current) Notifications.removeNotificationSubscription(notifListener.current);
    };
  }, []);

  const addInAppNotif = (notif: InAppNotification) => {
    setInAppNotifs(prev => [notif, ...prev.slice(0, 4)]); // max 5
    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      setInAppNotifs(prev => prev.filter(n => n.id !== notif.id));
    }, 5000);
  };

  const dismissNotif = (id: string) => {
    setInAppNotifs(prev => prev.filter(n => n.id !== id));
  };

  const scheduleBillNotification = useCallback(async (
    billName: string,
    amount: number,
    dueDate: string,
    billId: string,
    daysBeforeOptions: number[] = [7, 3, 1, 0]
  ) => {
    const due = new Date(dueDate);
    const now = new Date();
    const scheduled: string[] = [];

    for (const daysBefore of daysBeforeOptions) {
      const triggerDate = new Date(due);
      triggerDate.setDate(triggerDate.getDate() - daysBefore);
      triggerDate.setHours(9, 0, 0, 0); // 9am

      if (triggerDate <= now) continue;

      const title = daysBefore === 0
        ? `⚠️ Bill Due Today: ${billName}`
        : `📅 Bill Due in ${daysBefore} Day${daysBefore !== 1 ? 's' : ''}`;
      const body = `${billName} — $${amount.toFixed(2)} CAD due ${daysBefore === 0 ? 'today' : `on ${dueDate}`}`;

      if (Platform.OS === 'web' && 'Notification' in window && Notification.permission === 'granted') {
        // Schedule via setTimeout for web (browser notifications)
        const delay = triggerDate.getTime() - now.getTime();
        if (delay < 7 * 24 * 60 * 60 * 1000) { // only schedule within 7 days for web
          const timerId = window.setTimeout(() => {
            new Notification(title, { body, icon: '/favicon.ico', tag: `bill-${billId}-${daysBefore}` });
            addInAppNotif({ id: `${billId}-${daysBefore}`, title, body, type: daysBefore === 0 ? 'warning' : 'info', billId });
          }, delay);
          scheduled.push(`timer-${timerId}`);
        }
      } else if (Platform.OS !== 'web') {
        // Native push notification
        try {
          const notifId = await Notifications.scheduleNotificationAsync({
            content: { title, body, data: { billId, daysBeforedue: daysBefore } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: triggerDate },
          });
          scheduled.push(notifId);
        } catch {}
      }
    }

    // Also add an immediate in-app alert if due within 3 days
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

    return scheduled;
  }, []);

  const cancelBillNotification = useCallback(async (billId: string) => {
    if (Platform.OS !== 'web') {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const n of scheduled) {
        const data = n.content.data as any;
        if (data?.billId === billId) {
          await Notifications.cancelScheduledNotificationAsync(n.identifier);
        }
      }
    }
  }, []);

  const showInAppAlert = useCallback((title: string, body: string, type: 'warning' | 'info' | 'success' = 'info') => {
    addInAppNotif({ id: `alert-${Date.now()}`, title, body, type });
  }, []);

  return {
    permissionStatus,
    requestPermissions,
    inAppNotifs,
    dismissNotif,
    scheduleBillNotification,
    cancelBillNotification,
    showInAppAlert,
  };
}
