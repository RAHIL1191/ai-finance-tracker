import { useState, useCallback } from 'react';

// expo-notifications removed from Expo Go SDK 53+.
// We use pure in-app state-based notifications that work everywhere.

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  type: 'warning' | 'info' | 'success';
  billId?: string;
}

export function useNotifications() {
  const [inAppNotifs, setInAppNotifs] = useState<InAppNotification[]>([]);

  const addInAppNotif = useCallback((notif: InAppNotification) => {
    setInAppNotifs(prev => [notif, ...prev.slice(0, 4)]);
    setTimeout(() => {
      setInAppNotifs(prev => prev.filter(n => n.id !== notif.id));
    }, 5000);
  }, []);

  const dismissNotif = useCallback((id: string) => {
    setInAppNotifs(prev => prev.filter(n => n.id !== id));
  }, []);

  const requestPermissions = useCallback(async () => false, []);

  const scheduleBillNotification = useCallback((
    billName: string,
    amount: number,
    dueDate: string,
    billId: string,
  ) => {
    const due = new Date(dueDate);
    const now = new Date();
    const daysUntilDue = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntilDue <= 3 && daysUntilDue >= 0) {
      addInAppNotif({
        id: `inapp-${billId}`,
        title: daysUntilDue === 0
          ? `⚠️ ${billName} Due Today!`
          : `📅 ${billName} Due in ${daysUntilDue} Day${daysUntilDue !== 1 ? 's' : ''}`,
        body: `$${amount.toFixed(2)} CAD`,
        type: daysUntilDue === 0 ? 'warning' : 'info',
        billId,
      });
    }
  }, [addInAppNotif]);

  const showInAppAlert = useCallback((title: string, body: string, type: 'warning' | 'info' | 'success' = 'info') => {
    addInAppNotif({ id: `alert-${Date.now()}`, title, body, type });
  }, [addInAppNotif]);

  return { inAppNotifs, dismissNotif, requestPermissions, scheduleBillNotification, showInAppAlert };
}
