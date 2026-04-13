import { useEffect, useRef } from 'react';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Ionicons } from '@expo/vector-icons';

export default function AuthCallback() {
  const { session_id } = useLocalSearchParams<{ session_id: string }>();
  const { login } = useAuth();
  const router = useRouter();
  const { colors } = useTheme();
  const hasProcessed = useRef(false);

  useEffect(() => {
    if (hasProcessed.current) return;
    hasProcessed.current = true;

    if (!session_id) {
      router.replace('/login');
      return;
    }

    login(session_id).then(success => {
      if (success) {
        router.replace('/(tabs)/dashboard');
      } else {
        router.replace('/login');
      }
    });
  }, [session_id]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.iconContainer, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="trending-up" size={32} color={colors.primary} />
        </View>
        <ActivityIndicator size="large" color={colors.primary} style={styles.spinner} />
        <Text style={[styles.title, { color: colors.text }]}>Signing you in...</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Setting up your FinSight account
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: {
    padding: 40, borderRadius: 20, borderWidth: 1,
    alignItems: 'center', width: '100%', maxWidth: 360,
  },
  iconContainer: {
    width: 64, height: 64, borderRadius: 20,
    justifyContent: 'center', alignItems: 'center', marginBottom: 24,
  },
  spinner: { marginBottom: 16 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  subtitle: { fontSize: 14, textAlign: 'center' },
});
