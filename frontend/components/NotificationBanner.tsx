import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import type { InAppNotification } from '../hooks/useNotifications';

const TYPE_CONFIG = {
  warning: { icon: 'warning' as const, bg: '#FEF3C7', border: '#F59E0B', text: '#92400E', icon_color: '#F59E0B' },
  info: { icon: 'information-circle' as const, bg: '#EFF6FF', border: '#2563eb', text: '#1e3a5f', icon_color: '#2563eb' },
  success: { icon: 'checkmark-circle' as const, bg: '#ECFDF5', border: '#10B981', text: '#064e3b', icon_color: '#10B981' },
};

interface Props {
  notifications: InAppNotification[];
  onDismiss: (id: string) => void;
}

export default function NotificationBanner({ notifications, onDismiss }: Props) {
  if (notifications.length === 0) return null;

  return (
    <View style={styles.container} pointerEvents="box-none">
      {notifications.map(notif => {
        const cfg = TYPE_CONFIG[notif.type] || TYPE_CONFIG.info;
        return (
          <View
            key={notif.id}
            testID={`notification-banner-${notif.id}`}
            style={[styles.banner, { backgroundColor: cfg.bg, borderColor: cfg.border }]}
          >
            <Ionicons name={cfg.icon} size={20} color={cfg.icon_color} />
            <View style={styles.content}>
              <Text style={[styles.title, { color: cfg.text }]}>{notif.title}</Text>
              {notif.body ? <Text style={[styles.body, { color: cfg.text }]}>{notif.body}</Text> : null}
            </View>
            <TouchableOpacity onPress={() => onDismiss(notif.id)} style={styles.dismiss}>
              <Ionicons name="close" size={16} color={cfg.text} />
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    zIndex: 9999,
    gap: 8,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  content: { flex: 1 },
  title: { fontSize: 13, fontWeight: '700' },
  body: { fontSize: 12, marginTop: 2 },
  dismiss: { padding: 4 },
});
