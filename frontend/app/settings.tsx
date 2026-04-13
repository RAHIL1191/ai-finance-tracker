import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Switch, Image, ActivityIndicator, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { apiPatch, apiPost } from '../utils/api';

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const { user, logout, updateUser } = useAuth();
  const router = useRouter();
  const [aiModel, setAiModel] = useState(user?.ai_model || 'gpt-5.2');
  const [notifications, setNotifications] = useState(user?.notifications || {
    email: true, bill_reminders: true, weekly_report: false, anomaly_alerts: true
  });
  const [saving, setSaving] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'notifications' | 'ai'>('profile');

  const savePreferences = async (updates: any) => {
    setSaving(true);
    try {
      await apiPatch('/api/user/preferences', updates);
      updateUser(updates);
    } catch {}
    setSaving(false);
  };

  const handleNotificationToggle = async (key: string, value: boolean) => {
    const updated = { ...notifications, [key]: value };
    setNotifications(updated);
    await savePreferences({ notifications: updated });
  };

  const handleSendDigest = async () => {
    setSendingDigest(true);
    try {
      const res = await apiPost('/api/email/digest', {});
      Alert.alert('✅ Digest Sent', res.message || `Weekly digest sent to ${user?.email}`);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to send digest. Please try again.');
    }
    setSendingDigest(false);
  };

  const handleSaveAIModel = async () => {
    await savePreferences({ ai_model: aiModel });
    Alert.alert('Saved', 'AI model preference updated');
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: async () => {
        await logout();
        router.replace('/login');
      }},
    ]);
  };

  const THEMES = [
    { label: 'System', value: 'system', icon: 'phone-portrait-outline' },
    { label: 'Light', value: 'light', icon: 'sunny-outline' },
    { label: 'Dark', value: 'dark', icon: 'moon-outline' },
  ] as const;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['all']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
      </View>

      {/* User Card */}
      <View style={[styles.userCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {user?.picture ? (
          <Image source={{ uri: user.picture }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatarFallback, { backgroundColor: colors.primary }]}>
            <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase() || 'U'}</Text>
          </View>
        )}
        <View style={styles.userInfo}>
          <Text style={[styles.userName, { color: colors.text }]}>{user?.name || 'User'}</Text>
          <Text style={[styles.userEmail, { color: colors.textSecondary }]}>{user?.email || ''}</Text>
          <View style={[styles.planBadge, { backgroundColor: colors.primaryLight }]}>
            <Text style={[styles.planText, { color: colors.primary }]}>🇨🇦 CAD · en-CA</Text>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <View style={[styles.tabs, { backgroundColor: colors.surfaceSecondary }]}>
        {(['profile', 'notifications', 'ai'] as const).map(tab => (
          <TouchableOpacity key={tab} testID={`settings-tab-${tab}`} style={[styles.tab, activeTab === tab && { backgroundColor: colors.surface }]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, { color: activeTab === tab ? colors.primary : colors.textSecondary }]}>
              {tab === 'ai' ? 'AI Model' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {activeTab === 'profile' && (
          <>
            {/* Theme */}
            <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
              <View style={styles.themeRow}>
                {THEMES.map(t => (
                  <TouchableOpacity
                    key={t.value}
                    testID={`theme-${t.value}`}
                    style={[styles.themeBtn, { backgroundColor: mode === t.value ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]}
                    onPress={() => setMode(t.value)}
                  >
                    <Ionicons name={t.icon} size={18} color={mode === t.value ? '#fff' : colors.textSecondary} />
                    <Text style={[styles.themeBtnText, { color: mode === t.value ? '#fff' : colors.text }]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Quick Links */}
            <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Finance</Text>
              {[
                { label: 'Net Worth', icon: 'trending-up', route: '/networth', color: colors.primary },
                { label: 'Portfolio', icon: 'pie-chart', route: '/portfolio', color: '#8B5CF6' },
                { label: 'Budgets & Goals', icon: 'wallet', route: '/budgets', color: '#10B981' },
              ].map(item => (
                <TouchableOpacity
                  key={item.label}
                  testID={`settings-${item.label.toLowerCase()}`}
                  style={[styles.settingsRow, { borderBottomColor: colors.border }]}
                  onPress={() => router.push(item.route as any)}
                >
                  <View style={[styles.rowIcon, { backgroundColor: item.color + '20' }]}>
                    <Ionicons name={item.icon as any} size={18} color={item.color} />
                  </View>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{item.label}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                </TouchableOpacity>
              ))}
            </View>

            {/* Sign Out */}
            <TouchableOpacity testID="sign-out-btn" style={[styles.signOutBtn, { backgroundColor: colors.dangerLight, borderColor: colors.danger }]} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
              <Text style={[styles.signOutText, { color: colors.danger }]}>Sign Out</Text>
            </TouchableOpacity>
          </>
        )}

        {activeTab === 'notifications' && (
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Notification Preferences</Text>
            {[
              { key: 'email', label: 'Email Notifications', description: 'Receive notifications via email', icon: 'mail-outline' },
              { key: 'bill_reminders', label: 'Bill Reminders', description: 'Get reminded before bills are due', icon: 'calendar-outline' },
              { key: 'weekly_report', label: 'Weekly Report', description: 'Receive weekly spending summaries', icon: 'bar-chart-outline' },
              { key: 'anomaly_alerts', label: 'Anomaly Alerts', description: 'Alerts for unusual spending patterns', icon: 'warning-outline' },
            ].map(item => (
              <View key={item.key} style={[styles.notifRow, { borderBottomColor: colors.border }]}>
                <View style={[styles.rowIcon, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name={item.icon as any} size={18} color={colors.primary} />
                </View>
                <View style={styles.notifInfo}>
                  <Text style={[styles.notifLabel, { color: colors.text }]}>{item.label}</Text>
                  <Text style={[styles.notifDesc, { color: colors.textSecondary }]}>{item.description}</Text>
                </View>
                <Switch
                  testID={`notif-${item.key}`}
                  value={notifications[item.key as keyof typeof notifications]}
                  onValueChange={v => handleNotificationToggle(item.key, v)}
                  trackColor={{ false: colors.border, true: colors.primary + '80' }}
                  thumbColor={notifications[item.key as keyof typeof notifications] ? colors.primary : colors.textTertiary}
                />
              </View>
            ))}

            {/* Send weekly digest manually */}
            <View style={[styles.digestBox, { backgroundColor: colors.primaryLight, borderColor: colors.primary + '40' }]}>
              <View style={styles.digestInfo}>
                <Ionicons name="mail" size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notifLabel, { color: colors.text }]}>Send Weekly Digest Now</Text>
                  <Text style={[styles.notifDesc, { color: colors.textSecondary }]}>
                    Sends your spending summary to {user?.email}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                testID="send-digest-btn"
                style={[styles.digestBtn, { backgroundColor: colors.primary, opacity: sendingDigest ? 0.7 : 1 }]}
                onPress={handleSendDigest}
                disabled={sendingDigest}
              >
                {sendingDigest
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.digestBtnText}>Send</Text>}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeTab === 'ai' && (
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Model Configuration</Text>
            <View style={[styles.aiNote, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="information-circle" size={16} color={colors.primary} />
              <Text style={[styles.aiNoteText, { color: colors.primary }]}>
                Powered by Emergent Universal Key. You can switch to any OpenRouter model by providing the model ID.
              </Text>
            </View>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Model ID</Text>
            <TextInput
              testID="ai-model-input"
              style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
              placeholder="e.g. gpt-5.2, anthropic/claude-sonnet-4-5"
              placeholderTextColor={colors.textTertiary}
              value={aiModel}
              onChangeText={setAiModel}
              autoCapitalize="none"
            />
            <Text style={[styles.modelHint, { color: colors.textTertiary }]}>
              Currently using: {user?.ai_model || 'gpt-5.2'}
            </Text>
            <TouchableOpacity testID="save-ai-model" style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={handleSaveAIModel} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save Model Preference</Text>}
            </TouchableOpacity>

            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 24 }]}>Popular Models</Text>
            {[
              { model: 'gpt-5.2', provider: 'OpenAI', desc: 'Latest GPT model' },
              { model: 'anthropic/claude-sonnet-4-5', provider: 'Anthropic', desc: 'Claude Sonnet (balance)' },
              { model: 'google/gemini-2.5-flash', provider: 'Google', desc: 'Gemini Flash (fast)' },
            ].map(m => (
              <TouchableOpacity key={m.model} testID={`model-${m.model}`} style={[styles.modelOption, { borderColor: colors.border, backgroundColor: aiModel === m.model ? colors.primaryLight : 'transparent' }]} onPress={() => setAiModel(m.model)}>
                <View>
                  <Text style={[styles.modelName, { color: colors.text }]}>{m.model}</Text>
                  <Text style={[styles.modelProvider, { color: colors.textSecondary }]}>{m.provider} · {m.desc}</Text>
                </View>
                {aiModel === m.model && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ height: 48 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  headerTitle: { fontSize: 20, fontWeight: '700' },
  userCard: { flexDirection: 'row', alignItems: 'center', margin: 16, borderRadius: 16, borderWidth: 1, padding: 16, gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarFallback: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  userInfo: { flex: 1, gap: 4 },
  userName: { fontSize: 17, fontWeight: '700' },
  userEmail: { fontSize: 13 },
  planBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, marginTop: 4 },
  planText: { fontSize: 12, fontWeight: '600' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderRadius: 14, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  tabText: { fontSize: 13, fontWeight: '600' },
  scroll: { padding: 16, gap: 12 },
  section: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 0 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 14 },
  themeRow: { flexDirection: 'row', gap: 8 },
  themeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, borderWidth: 1, paddingVertical: 10 },
  themeBtnText: { fontSize: 12, fontWeight: '600' },
  settingsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, gap: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  signOutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, paddingVertical: 14, marginTop: 8 },
  signOutText: { fontSize: 15, fontWeight: '600' },
  notifRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, gap: 12 },
  notifInfo: { flex: 1 },
  notifLabel: { fontSize: 15, fontWeight: '500' },
  notifDesc: { fontSize: 12, marginTop: 2 },
  digestBox: {
    borderRadius: 14, borderWidth: 1, padding: 14, marginTop: 12, gap: 10,
  },
  digestInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  digestBtn: {
    alignSelf: 'flex-end', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10, minWidth: 70, alignItems: 'center',
  },
  digestBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  aiNote: { flexDirection: 'row', gap: 8, borderRadius: 12, padding: 12, alignItems: 'flex-start', marginBottom: 4 },
  aiNoteText: { fontSize: 13, flex: 1, lineHeight: 18 },
  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  modelHint: { fontSize: 12, marginTop: 6 },
  saveBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  modelOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 12, borderWidth: 1, padding: 14, marginTop: 8 },
  modelName: { fontSize: 14, fontWeight: '600' },
  modelProvider: { fontSize: 12, marginTop: 2 },
});
