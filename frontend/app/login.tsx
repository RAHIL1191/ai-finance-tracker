import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

// Required to properly finish auth sessions on Android
WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const { colors } = useTheme();
  const { login } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      if (Platform.OS === 'web') {
        // Web: full page redirect — ASWebAuthenticationSession not needed
        if (typeof window !== 'undefined' && window.location) {
          const redirectUrl = window.location.origin + '/';
          // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
          window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
        }
        return; // Page navigates away — loading stays true intentionally
      }

      // Native (Expo Go / standalone): MUST use a custom URL scheme so that
      // ASWebAuthenticationSession (iOS) / Chrome Custom Tabs (Android) can
      // intercept the redirect and close the browser automatically.
      // Linking.createURL('/') returns:
      //   Expo Go  → exp://cashflow-preview-5.preview.emergentagent.com/
      //   Standalone → frontend:// (scheme from app.json)
      const redirectUrl = Linking.createURL('/');
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

      console.log('[Auth] redirectUrl:', redirectUrl);
      console.log('[Auth] authUrl:', authUrl);

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);

      console.log('[Auth] result type:', result.type);
      if (result.type === 'success') {
        console.log('[Auth] result url:', result.url);
      }

      if (result.type === 'success') {
        const url = result.url;
        let sessionId: string | null = null;

        // Primary: parse session_id from hash fragment (#session_id=xxx)
        const hashIdx = url.indexOf('#');
        if (hashIdx !== -1) {
          const params = new URLSearchParams(url.substring(hashIdx + 1));
          sessionId = params.get('session_id');
        }
        // Fallback: check query string (?session_id=xxx)
        if (!sessionId) {
          try {
            const qIdx = url.indexOf('?');
            if (qIdx !== -1) {
              const params = new URLSearchParams(url.substring(qIdx + 1));
              sessionId = params.get('session_id');
            }
          } catch {}
        }

        console.log('[Auth] sessionId found:', !!sessionId);

        if (sessionId) {
          const success = await login(sessionId);
          if (success) {
            router.replace('/(tabs)/dashboard');
            return;
          }
          setErrorMsg('Authentication failed. Please try again.');
        } else {
          setErrorMsg('Session not received. Please try again.');
        }
      } else if (result.type === 'cancel') {
        // User closed the browser — no error shown
      } else {
        setErrorMsg('Sign-in was dismissed. Please try again.');
      }
    } catch (e: any) {
      console.error('[Auth] error:', e);
      setErrorMsg(e?.message || 'Something went wrong. Please try again.');
    }

    setLoading(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        {/* Logo */}
        <View style={[styles.logoContainer, { backgroundColor: colors.primary }]}>
          <Ionicons name="trending-up" size={40} color="#fff" />
        </View>
        <Text style={[styles.appName, { color: colors.text }]}>FinSight</Text>
        <Text style={[styles.tagline, { color: colors.textSecondary }]}>
          Your intelligent Canadian finance companion
        </Text>

        {/* Features */}
        <View style={[styles.featuresCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {[
            { icon: 'bar-chart', label: 'Track spending & income', color: colors.primary },
            { icon: 'bulb', label: 'AI-powered financial insights', color: '#10B981' },
            { icon: 'shield-checkmark', label: 'TFSA, RRSP & Canadian tax support', color: '#F59E0B' },
            { icon: 'trending-up', label: 'Portfolio & net worth tracking', color: '#8B5CF6' },
          ].map((f, i) => (
            <View key={i} style={styles.featureRow}>
              <View style={[styles.featureIcon, { backgroundColor: f.color + '20' }]}>
                <Ionicons name={f.icon as any} size={18} color={f.color} />
              </View>
              <Text style={[styles.featureText, { color: colors.text }]}>{f.label}</Text>
            </View>
          ))}
        </View>

        {/* Error message */}
        {errorMsg ? (
          <View style={[styles.errorBox, { backgroundColor: '#FEF2F2', borderColor: '#EF4444' }]}>
            <Ionicons name="alert-circle" size={16} color="#EF4444" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Google Button */}
        <TouchableOpacity
          testID="google-login-button"
          style={[styles.googleBtn, { backgroundColor: loading ? colors.primaryLight : colors.primary }]}
          onPress={handleGoogleLogin}
          activeOpacity={0.85}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color="#fff" style={styles.googleIcon} />
              <Text style={styles.googleBtnText}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={[styles.terms, { color: colors.textTertiary }]}>
          By continuing, you agree to our Terms of Service and Privacy Policy
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  content: { width: '100%', maxWidth: 400, alignItems: 'center' },
  logoContainer: {
    width: 80, height: 80, borderRadius: 24,
    justifyContent: 'center', alignItems: 'center', marginBottom: 16,
  },
  appName: { fontSize: 36, fontWeight: '700', letterSpacing: -0.8, marginBottom: 8 },
  tagline: { fontSize: 16, textAlign: 'center', marginBottom: 32, lineHeight: 24 },
  featuresCard: {
    width: '100%', borderRadius: 16, borderWidth: 1,
    padding: 20, marginBottom: 32, gap: 16,
  },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  featureText: { fontSize: 15, fontWeight: '500', flex: 1 },
  googleBtn: {
    width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, paddingVertical: 16, gap: 10, marginBottom: 16, minHeight: 54,
  },
  googleIcon: {},
  googleBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  terms: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  errorBox: {
    width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 10, borderWidth: 1, padding: 12, marginBottom: 12,
  },
  errorText: { color: '#EF4444', fontSize: 13, flex: 1 },
});
