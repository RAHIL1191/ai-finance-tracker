import { View, Text, TouchableOpacity, StyleSheet, Platform, Image } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Ionicons } from '@expo/vector-icons';

export default function LoginScreen() {
  const { colors, isDark } = useTheme();

  const handleGoogleLogin = () => {
    if (typeof window !== 'undefined') {
      // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
      const redirectUrl = window.location.origin + '/';
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    }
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

        {/* Google Button */}
        <TouchableOpacity
          testID="google-login-button"
          style={[styles.googleBtn, { backgroundColor: colors.primary }]}
          onPress={handleGoogleLogin}
          activeOpacity={0.85}
        >
          <Ionicons name="logo-google" size={20} color="#fff" style={styles.googleIcon} />
          <Text style={styles.googleBtnText}>Continue with Google</Text>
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
    borderRadius: 12, paddingVertical: 16, gap: 10, marginBottom: 16,
  },
  googleIcon: {},
  googleBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  terms: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
});
