import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Modal, TextInput, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl, useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-gifted-charts';
import { useTheme } from '../context/ThemeContext';
import { apiGet, apiPost } from '../utils/api';
import { formatCAD, formatDate } from '../utils/formatters';

interface Snapshot {
  networth_id: string; date: string; net_worth: number;
  assets: Record<string, number>; liabilities: Record<string, number>;
}

export default function NetWorthScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const emptyForm = {
    bank_balances: '', investments: '', rrsp: '', tfsa: '',
    real_estate: '', vehicles: '', crypto: '', other_assets: '',
    mortgage: '', heloc: '', car_loans: '', student_loans: '',
    credit_cards: '', line_of_credit: '', other_liabilities: '',
  };
  const [form, setForm] = useState(emptyForm);

  const fetch = useCallback(async () => {
    try {
      const res = await apiGet('/api/networth');
      setSnapshots(res.snapshots || []);
    } catch {}
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const latest = snapshots[0];
  const totalAssets = latest ? sumObj(latest.assets) : 0;
  const totalLiabilities = latest ? sumObj(latest.liabilities) : 0;

  const lineData = snapshots.slice().reverse().map(s => ({
    value: s.net_worth,
    label: s.date.slice(0, 7),
    labelTextStyle: { color: colors.textSecondary, fontSize: 10 },
  }));

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const body: any = {};
      Object.entries(form).forEach(([k, v]) => { body[k] = parseFloat(v) || 0; });
      await apiPost('/api/networth', body);
      setShowForm(false);
      setForm(emptyForm);
      fetch();
    } catch {}
    setSubmitting(false);
  };

  const previewNW = Object.entries(form).reduce((acc, [k, v]) => {
    const val = parseFloat(v) || 0;
    const liabKeys = ['mortgage', 'heloc', 'car_loans', 'student_loans', 'credit_cards', 'line_of_credit', 'other_liabilities'];
    return liabKeys.some(lk => k === lk) ? acc - val : acc + val;
  }, 0);

  if (loading) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;

  const ASSET_FIELDS = [
    { key: 'bank_balances', label: 'Bank Balances', icon: '🏦' },
    { key: 'investments', label: 'Investments', icon: '📈' },
    { key: 'rrsp', label: 'RRSP', icon: '🇨🇦' },
    { key: 'tfsa', label: 'TFSA', icon: '🇨🇦' },
    { key: 'real_estate', label: 'Real Estate', icon: '🏠' },
    { key: 'vehicles', label: 'Vehicles', icon: '🚗' },
    { key: 'crypto', label: 'Crypto', icon: '₿' },
    { key: 'other_assets', label: 'Other Assets', icon: '💼' },
  ];

  const LIABILITY_FIELDS = [
    { key: 'mortgage', label: 'Mortgage', icon: '🏠' },
    { key: 'heloc', label: 'HELOC', icon: '🏠' },
    { key: 'car_loans', label: 'Car Loans', icon: '🚗' },
    { key: 'student_loans', label: 'Student Loans', icon: '🎓' },
    { key: 'credit_cards', label: 'Credit Cards', icon: '💳' },
    { key: 'line_of_credit', label: 'Line of Credit', icon: '💳' },
    { key: 'other_liabilities', label: 'Other Liabilities', icon: '💼' },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['all']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Net Worth</Text>
        <TouchableOpacity testID="add-snapshot-btn" style={[styles.headerBtn, { backgroundColor: colors.primary }]} onPress={() => setShowForm(true)}>
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.headerBtnText}>Add Snapshot</Text>
        </TouchableOpacity>
      </View>

      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetch(); }} tintColor={colors.primary} />} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Current Net Worth */}
        <View style={[styles.nwCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.nwLabel}>Current Net Worth</Text>
          <Text style={styles.nwValue}>{formatCAD(latest?.net_worth || 0)}</Text>
          {latest && <Text style={styles.nwDate}>Last updated: {formatDate(latest.date)}</Text>}
        </View>

        {/* Assets vs Liabilities */}
        <View style={styles.row}>
          <View testID="assets-card" style={[styles.halfCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="arrow-up-circle" size={22} color={colors.success} />
            <Text style={[styles.halfCardAmount, { color: colors.success }]}>{formatCAD(totalAssets)}</Text>
            <Text style={[styles.halfCardLabel, { color: colors.textSecondary }]}>Total Assets</Text>
          </View>
          <View testID="liabilities-card" style={[styles.halfCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="arrow-down-circle" size={22} color={colors.danger} />
            <Text style={[styles.halfCardAmount, { color: colors.danger }]}>{formatCAD(totalLiabilities)}</Text>
            <Text style={[styles.halfCardLabel, { color: colors.textSecondary }]}>Total Liabilities</Text>
          </View>
        </View>

        {/* Trend Chart */}
        {lineData.length > 1 && (
          <View testID="networth-chart" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Net Worth Trend</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <LineChart
                data={lineData}
                height={160}
                width={Math.max(width - 64, lineData.length * 80)}
                color={colors.primary}
                dataPointsColor={colors.primary}
                xAxisLabelTexts={lineData.map(d => d.label)}
                xAxisTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
                yAxisTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
                xAxisThickness={1}
                yAxisThickness={0}
                xAxisColor={colors.border}
                curved
                areaChart
                startFillColor={colors.primary + '30'}
                endFillColor={colors.primary + '05'}
                hideRules
                noOfSections={4}
              />
            </ScrollView>
          </View>
        )}

        {/* Latest Breakdown */}
        {latest && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Asset Breakdown</Text>
            {Object.entries(latest.assets).filter(([, v]) => v > 0).map(([k, v]) => {
              const field = ASSET_FIELDS.find(f => f.key === k);
              return (
                <View key={k} style={[styles.breakdownRow, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.breakdownLabel, { color: colors.text }]}>{field?.icon} {field?.label || k}</Text>
                  <Text style={[styles.breakdownValue, { color: colors.success }]}>{formatCAD(v)}</Text>
                </View>
              );
            })}
            {Object.entries(latest.liabilities).filter(([, v]) => v > 0).map(([k, v]) => {
              const field = LIABILITY_FIELDS.find(f => f.key === k);
              return (
                <View key={k} style={[styles.breakdownRow, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.breakdownLabel, { color: colors.text }]}>{field?.icon} {field?.label || k}</Text>
                  <Text style={[styles.breakdownValue, { color: colors.danger }]}>-{formatCAD(v)}</Text>
                </View>
              );
            })}
          </View>
        )}

        {/* History */}
        {snapshots.length > 1 && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>History</Text>
            {snapshots.slice(0, 6).map((s, i) => (
              <View key={s.networth_id} style={[styles.historyRow, i < 5 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                <Text style={[styles.historyDate, { color: colors.textSecondary }]}>{formatDate(s.date)}</Text>
                <Text style={[styles.historyValue, { color: s.net_worth >= 0 ? colors.success : colors.danger }]}>
                  {formatCAD(s.net_worth)}
                </Text>
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Add Snapshot Modal */}
      <Modal visible={showForm} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>New Net Worth Snapshot</Text>
              <TouchableOpacity onPress={() => setShowForm(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Preview */}
              <View style={[styles.previewCard, { backgroundColor: previewNW >= 0 ? colors.successLight : colors.dangerLight }]}>
                <Text style={[styles.previewLabel, { color: previewNW >= 0 ? colors.success : colors.danger }]}>Calculated Net Worth</Text>
                <Text style={[styles.previewValue, { color: previewNW >= 0 ? colors.success : colors.danger }]}>{formatCAD(previewNW)}</Text>
              </View>

              <Text style={[styles.sectionHeader, { color: colors.primary }]}>ASSETS</Text>
              {ASSET_FIELDS.map(f => (
                <View key={f.key} style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>{f.icon} {f.label}</Text>
                  <TextInput
                    testID={`nw-${f.key}`}
                    style={[styles.formInput, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                    placeholder="0.00"
                    placeholderTextColor={colors.textTertiary}
                    keyboardType="decimal-pad"
                    value={form[f.key as keyof typeof form]}
                    onChangeText={v => setForm(prev => ({ ...prev, [f.key]: v }))}
                  />
                </View>
              ))}

              <Text style={[styles.sectionHeader, { color: colors.danger }]}>LIABILITIES</Text>
              {LIABILITY_FIELDS.map(f => (
                <View key={f.key} style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>{f.icon} {f.label}</Text>
                  <TextInput
                    testID={`nw-${f.key}`}
                    style={[styles.formInput, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                    placeholder="0.00"
                    placeholderTextColor={colors.textTertiary}
                    keyboardType="decimal-pad"
                    value={form[f.key as keyof typeof form]}
                    onChangeText={v => setForm(prev => ({ ...prev, [f.key]: v }))}
                  />
                </View>
              ))}

              <TouchableOpacity testID="submit-networth" style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]} onPress={handleSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Save Snapshot</Text>}
              </TouchableOpacity>
              <View style={{ height: 32 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function sumObj(obj: Record<string, number> = {}): number {
  return Object.values(obj).reduce((a, b) => a + (b || 0), 0);
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  headerTitle: { fontSize: 20, fontWeight: '700' },
  headerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  headerBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  scroll: { padding: 16, gap: 12 },
  nwCard: { borderRadius: 20, padding: 24 },
  nwLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginBottom: 8 },
  nwValue: { color: '#fff', fontSize: 36, fontWeight: '700', letterSpacing: -0.5 },
  nwDate: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 8 },
  row: { flexDirection: 'row', gap: 12 },
  halfCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 16, alignItems: 'center', gap: 6 },
  halfCardAmount: { fontSize: 20, fontWeight: '700' },
  halfCardLabel: { fontSize: 12 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  cardTitle: { fontSize: 17, fontWeight: '700', marginBottom: 12 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1 },
  breakdownLabel: { fontSize: 14, flex: 1 },
  breakdownValue: { fontSize: 14, fontWeight: '600' },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  historyDate: { fontSize: 14 },
  historyValue: { fontSize: 15, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '92%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  previewCard: { borderRadius: 14, padding: 16, alignItems: 'center', marginBottom: 16, gap: 4 },
  previewLabel: { fontSize: 12, fontWeight: '600' },
  previewValue: { fontSize: 28, fontWeight: '700' },
  sectionHeader: { fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 16, marginBottom: 8 },
  formRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  formLabel: { fontSize: 14, flex: 1 },
  formInput: { width: 130, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, textAlign: 'right' },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
