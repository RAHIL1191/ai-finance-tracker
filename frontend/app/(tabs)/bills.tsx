import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Modal, TextInput, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../utils/api';
import { formatCAD, formatDate, daysUntil } from '../../utils/formatters';
import { useNotifications } from '../../hooks/useNotifications';
import NotificationBanner from '../../components/NotificationBanner';

interface Bill {
  bill_id: string; name: string; category: string; amount: number;
  currency: string; due_date: string; recurrence: string; status: string; autopay: boolean; notes: string;
}

const STATUS_CONFIG: Record<string, { label: string; icon: any; color: string; bgColor: string }> = {
  upcoming: { label: 'Upcoming', icon: 'time-outline', color: '#2563eb', bgColor: '#EFF6FF' },
  overdue: { label: 'Overdue', icon: 'alert-circle', color: '#EF4444', bgColor: '#FEF2F2' },
  paid: { label: 'Paid', icon: 'checkmark-circle', color: '#10B981', bgColor: '#ECFDF5' },
};

export default function BillsScreen() {
  const { colors } = useTheme();
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'Bills & Utilities', amount: '', due_date: getTodayStr(), recurrence: 'monthly', autopay: false, notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const {
    inAppNotifs,
    dismissNotif,
    requestPermissions,
    scheduleBillNotification,
  } = useNotifications();

  // Request notification permissions on mount
  useEffect(() => {
    requestPermissions();
  }, [requestPermissions]);

  const fetchBills = useCallback(async () => {
    try {
      const res = await apiGet('/api/bills');
      const fetchedBills: Bill[] = res.bills || [];
      setBills(fetchedBills);
      // Schedule in-app alerts for upcoming bills due within 3 days
      fetchedBills.forEach(bill => {
        if (bill.status === 'upcoming' || bill.status === 'overdue') {
          scheduleBillNotification(bill.name, bill.amount, bill.due_date, bill.bill_id);
        }
      });
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, [scheduleBillNotification]);

  useEffect(() => { fetchBills(); }, [fetchBills]);

  const handleMarkPaid = async (bill: Bill) => {
    await apiPatch(`/api/bills/${bill.bill_id}`, { status: 'paid' });
    fetchBills();
  };

  const handleDelete = (billId: string) => {
    Alert.alert('Delete Bill', 'Remove this bill?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await apiDelete(`/api/bills/${billId}`); fetchBills(); } }
    ]);
  };

  const handleSubmit = async () => {
    if (!form.name || !form.amount) return;
    setSubmitting(true);
    try {
      await apiPost('/api/bills', { ...form, amount: parseFloat(form.amount) });
      setShowAdd(false);
      setForm({ name: '', category: 'Bills & Utilities', amount: '', due_date: getTodayStr(), recurrence: 'monthly', autopay: false, notes: '' });
      fetchBills();
    } catch (e) { console.error(e); }
    setSubmitting(false);
  };

  const filtered = activeFilter === 'all' ? bills : bills.filter(b => b.status === activeFilter);
  const overdue = bills.filter(b => b.status === 'overdue');
  const upcoming = bills.filter(b => b.status === 'upcoming');
  const paid = bills.filter(b => b.status === 'paid');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      {/* In-app notification banners */}
      <NotificationBanner notifications={inAppNotifs} onDismiss={dismissNotif} />
      {/* Summary Row */}
      <View style={styles.summaryRow}>
        {[
          { label: 'Overdue', count: overdue.length, amount: overdue.reduce((s, b) => s + b.amount, 0), color: colors.danger, bg: colors.dangerLight, key: 'overdue' },
          { label: 'Upcoming', count: upcoming.length, amount: upcoming.reduce((s, b) => s + b.amount, 0), color: colors.primary, bg: colors.primaryLight, key: 'upcoming' },
          { label: 'Paid', count: paid.length, amount: paid.reduce((s, b) => s + b.amount, 0), color: colors.success, bg: colors.successLight, key: 'paid' },
        ].map(s => (
          <TouchableOpacity key={s.key} testID={`filter-${s.key}`} style={[styles.summaryCard, { backgroundColor: activeFilter === s.key ? s.color : colors.surface, borderColor: activeFilter === s.key ? s.color : colors.border }]} onPress={() => setActiveFilter(activeFilter === s.key ? 'all' : s.key)}>
            <Text style={[styles.summaryCount, { color: activeFilter === s.key ? '#fff' : s.color }]}>{s.count}</Text>
            <Text style={[styles.summaryLabel, { color: activeFilter === s.key ? 'rgba(255,255,255,0.8)' : colors.textSecondary }]}>{s.label}</Text>
            <Text style={[styles.summaryAmount, { color: activeFilter === s.key ? '#fff' : colors.text }]}>{formatCAD(s.amount)}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchBills(); }} tintColor={colors.primary} />} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={52} color={colors.border} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No bills found</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Tap + to add a bill and track due dates</Text>
            </View>
          ) : (
            filtered.map(bill => {
              const days = daysUntil(bill.due_date);
              const cfg = STATUS_CONFIG[bill.status] || STATUS_CONFIG.upcoming;
              return (
                <View testID={`bill-${bill.bill_id}`} key={bill.bill_id} style={[styles.billCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.billHeader}>
                    <View style={[styles.billIcon, { backgroundColor: cfg.bgColor }]}>
                      <Ionicons name={cfg.icon} size={22} color={cfg.color} />
                    </View>
                    <View style={styles.billInfo}>
                      <View style={styles.billTitleRow}>
                        <Text style={[styles.billName, { color: colors.text }]}>{bill.name}</Text>
                        <View style={[styles.statusBadge, { backgroundColor: cfg.bgColor }]}>
                          <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                        </View>
                      </View>
                      <Text style={[styles.billMeta, { color: colors.textSecondary }]}>
                        {bill.category} · {capitalizeFirst(bill.recurrence)}
                        {bill.autopay ? ' · Autopay ✓' : ''}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.billDivider, { backgroundColor: colors.border }]} />
                  <View style={styles.billFooter}>
                    <View>
                      <Text style={[styles.billAmount, { color: colors.text }]}>{formatCAD(bill.amount)}</Text>
                      <Text style={[styles.billDue, { color: bill.status === 'overdue' ? colors.danger : days <= 3 ? colors.warning : colors.textSecondary }]}>
                        {bill.status === 'overdue' ? `Overdue by ${Math.abs(days)} days` : bill.status === 'paid' ? `Paid` : `Due in ${days} days · ${formatDate(bill.due_date)}`}
                      </Text>
                    </View>
                    <View style={styles.billActions}>
                      {bill.status !== 'paid' && (
                        <TouchableOpacity testID={`mark-paid-${bill.bill_id}`} style={[styles.actionBtn, { backgroundColor: colors.successLight }]} onPress={() => handleMarkPaid(bill)}>
                          <Ionicons name="checkmark" size={16} color={colors.success} />
                          <Text style={[styles.actionBtnText, { color: colors.success }]}>Paid</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity testID={`delete-bill-${bill.bill_id}`} style={[styles.actionBtn, { backgroundColor: colors.dangerLight }]} onPress={() => handleDelete(bill.bill_id)}>
                        <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })
          )}
          <View style={{ height: 80 }} />
        </ScrollView>
      )}

      {/* FAB */}
      <TouchableOpacity testID="add-bill-fab" style={[styles.fab, { backgroundColor: colors.primary }]} onPress={() => setShowAdd(true)}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add Bill Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Bill</Text>
              <TouchableOpacity testID="close-add-bill" onPress={() => setShowAdd(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Bill Name *</Text>
              <TextInput testID="bill-name" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="e.g. Rogers Wireless" placeholderTextColor={colors.textTertiary} value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Amount (CAD) *</Text>
              <TextInput testID="bill-amount" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="0.00" placeholderTextColor={colors.textTertiary} keyboardType="decimal-pad" value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Due Date *</Text>
              <TextInput testID="bill-due-date" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textTertiary} value={form.due_date} onChangeText={v => setForm(f => ({ ...f, due_date: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Recurrence</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {['once', 'weekly', 'biweekly', 'monthly', 'quarterly', 'annually'].map(r => (
                  <TouchableOpacity key={r} style={[styles.catChip, { backgroundColor: form.recurrence === r ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, recurrence: r }))}>
                    <Text style={[styles.catText, { color: form.recurrence === r ? '#fff' : colors.text }]}>{capitalizeFirst(r)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity testID="bill-autopay-toggle" style={[styles.toggleRow, { borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, autopay: !f.autopay }))}>
                <Text style={[styles.toggleLabel, { color: colors.text }]}>Autopay Enabled</Text>
                <View style={[styles.toggleSwitch, { backgroundColor: form.autopay ? colors.primary : colors.border }]}>
                  <View style={[styles.toggleKnob, { marginLeft: form.autopay ? 18 : 2 }]} />
                </View>
              </TouchableOpacity>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Notes</Text>
              <TextInput testID="bill-notes" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="Optional notes..." placeholderTextColor={colors.textTertiary} value={form.notes} onChangeText={v => setForm(f => ({ ...f, notes: v }))} />
              <TouchableOpacity testID="submit-add-bill" style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]} onPress={handleSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Add Bill</Text>}
              </TouchableOpacity>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}
function capitalizeFirst(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  summaryRow: { flexDirection: 'row', padding: 12, gap: 8 },
  summaryCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12, alignItems: 'center', gap: 2 },
  summaryCount: { fontSize: 22, fontWeight: '700' },
  summaryLabel: { fontSize: 11, fontWeight: '500' },
  summaryAmount: { fontSize: 12, fontWeight: '600' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 12, gap: 10 },
  billCard: { borderRadius: 16, borderWidth: 1, padding: 16 },
  billHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  billIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  billInfo: { flex: 1 },
  billTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  billName: { fontSize: 15, fontWeight: '600' },
  billMeta: { fontSize: 12, marginTop: 3 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  statusText: { fontSize: 11, fontWeight: '600' },
  billDivider: { height: 1, marginBottom: 12 },
  billFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  billAmount: { fontSize: 20, fontWeight: '700' },
  billDue: { fontSize: 12, marginTop: 2 },
  billActions: { flexDirection: 'row', gap: 8 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  actionBtnText: { fontSize: 13, fontWeight: '600' },
  fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 8 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 48, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySubtitle: { fontSize: 14, textAlign: 'center' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  catChip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8 },
  catText: { fontSize: 13, fontWeight: '500' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, marginTop: 8 },
  toggleLabel: { fontSize: 15, fontWeight: '500' },
  toggleSwitch: { width: 42, height: 24, borderRadius: 12, justifyContent: 'center' },
  toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
