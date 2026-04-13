import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider, useAuth } from '../context/AuthContext';

// ─── CRITICAL: Capture session_id from URL hash IMMEDIATELY at module load ───
// Expo Router normalizes the URL and strips hash fragments before React effects run.
// We must grab it synchronously right here.
let PENDING_SESSION_ID: string | null = null;
if (typeof window !== 'undefined') {
  const hash = window.location.hash;
  if (hash?.includes('session_id=')) {
    try {
      const params = new URLSearchParams(hash.substring(1));
      PENDING_SESSION_ID = params.get('session_id');
      // Clear hash so Expo Router doesn't get confused by it
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {}
  }
}

// Handles the OAuth callback after user returns from Google
function AuthCallbackHandler() {
  const { login } = useAuth();
  const router = useRouter();
  const handled = useRef(false);

  useEffect(() => {
    if (!PENDING_SESSION_ID || handled.current) return;
    handled.current = true;
    const sid = PENDING_SESSION_ID;
    PENDING_SESSION_ID = null; // consume it
    login(sid).then(success => {
      if (success) {
        router.replace('/(tabs)/dashboard');
      } else {
        router.replace('/login');
      }
    });
  }, []);

  return null;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider pendingSessionId={PENDING_SESSION_ID}>
        <AuthCallbackHandler />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="auth-callback" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="networth" options={{ presentation: 'modal' }} />
          <Stack.Screen name="portfolio" options={{ presentation: 'modal' }} />
          <Stack.Screen name="budgets" options={{ presentation: 'modal' }} />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        </Stack>
        <StatusBar style="auto" />
      </AuthProvider>
    </ThemeProvider>
  );
}
