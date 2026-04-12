import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  TextInput, Modal, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl, Alert, ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../utils/api';
import { formatCAD, formatShortDate, CATEGORIES, CATEGORY_ICONS } from '../../utils/formatters';

interface Transaction {
  transaction_id: string; description: string; category: string;
  amount: number; type: string; date: string; merchant: string;
  status: string; notes: string;
}

function StatusBadge({ status, colors }: { status: string; colors: any }) {
  const cfg: Record<string, { label: string; bg: string; text: string }> = {
    confirmed: { label: 'Confirmed', bg: colors.successLight, text: colors.success },
    pending_review: { label: 'Pending', bg: colors.warningLight, text: colors.warning },
    rejected: { label: 'Rejected', bg: colors.dangerLight, text: colors.danger },
  };
  const c = cfg[status] || cfg['confirmed'];
  return (
    <View style={[{ backgroundColor: c.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 }]}>
      <Text style={{ color: c.text, fontSize: 11, fontWeight: '600' }}>{c.label}</Text>
    </View>
  );
}

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterType, setFilterType] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Add form state
  const [form, setForm] = useState({ description: '', amount: '', type: 'debit', category: '', merchant: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);

  const fetchTransactions = useCallback(async (p = 1, reset = false) => {
    try {
      let url = `/api/transactions?page=${p}&limit=25`;
      if (activeTab === 'pending') url += '&status=pending_review';
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (filterCategory) url += `&category=${encodeURIComponent(filterCategory)}`;
      if (filterType) url += `&type=${filterType}`;
      const res = await apiGet(url);
      if (reset || p === 1) {
        setTransactions(res.transactions || []);
      } else {
        setTransactions(prev => [...prev, ...(res.transactions || [])]);
      }
      setTotal(res.total || 0);
      setPage(p);
    } catch (e) {
      console.error('Transactions fetch error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab, search, filterCategory, filterType]);

  useEffect(() => { setLoading(true); fetchTransactions(1, true); }, [fetchTransactions]);

  const onRefresh = () => { setRefreshing(true); fetchTransactions(1, true); };

  const handleApprove = async (id: string) => {
    await apiPost(`/api/transactions/${id}/approve`, {});
    fetchTransactions(1, true);
  };

  const handleReject = async (id: string) => {
    await apiPost(`/api/transactions/${id}/reject`, {});
    fetchTransactions(1, true);
  };

  const handleDelete = (id: string) => {
    Alert.alert('Delete Transaction', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await apiDelete(`/api/transactions/${id}`);
        fetchTransactions(1, true);
      }},
    ]);
  };

  const handleAddSubmit = async () => {
    if (!form.description || !form.amount) return;
    setSubmitting(true);
    try {
      await apiPost('/api/transactions', {
        description: form.description, amount: parseFloat(form.amount),
        type: form.type, category: form.category || undefined,
        merchant: form.merchant, notes: form.notes,
        date: new Date().toISOString(),
      });
      setShowAddModal(false);
      setForm({ description: '', amount: '', type: 'debit', category: '', merchant: '', notes: '' });
      fetchTransactions(1, true);
    } catch (e) { console.error(e); }
    setSubmitting(false);
  };

  const renderItem = ({ item }: { item: Transaction }) => (
    <View testID={`transaction-${item.transaction_id}`} style={[styles.txCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.txRow}>
        <View style={[styles.txIcon, { backgroundColor: colors.surfaceSecondary }]}>
          <Text style={styles.txEmoji}>{CATEGORY_ICONS[item.category] || '📌'}</Text>
        </View>
        <View style={styles.txMain}>
          <Text style={[styles.txDesc, { color: colors.text }]} numberOfLines={1}>{item.description}</Text>
          <Text style={[styles.txMeta, { color: colors.textSecondary }]}>
            {item.category} · {formatShortDate(item.date)}
          </Text>
          <StatusBadge status={item.status} colors={colors} />
        </View>
        <View style={styles.txRight}>
          <Text style={[styles.txAmount, { color: item.type === 'credit' ? colors.success : colors.text }]}>
            {item.type === 'credit' ? '+' : '-'}{formatCAD(item.amount)}
          </Text>
          <View style={styles.txActions}>
            {item.status === 'pending_review' && (
              <>
                <TouchableOpacity testID={`approve-tx-${item.transaction_id}`} onPress={() => handleApprove(item.transaction_id)} style={[styles.actionBtn, { backgroundColor: colors.successLight }]}>
                  <Ionicons name="checkmark" size={14} color={colors.success} />
                </TouchableOpacity>
                <TouchableOpacity testID={`reject-tx-${item.transaction_id}`} onPress={() => handleReject(item.transaction_id)} style={[styles.actionBtn, { backgroundColor: colors.dangerLight }]}>
                  <Ionicons name="close" size={14} color={colors.danger} />
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity testID={`delete-tx-${item.transaction_id}`} onPress={() => handleDelete(item.transaction_id)} style={[styles.actionBtn, { backgroundColor: colors.dangerLight }]}>
              <Ionicons name="trash-outline" size={14} color={colors.danger} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      {/* Search + Filter Bar */}
      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <TextInput
          testID="search-transactions"
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search transactions..."
          placeholderTextColor={colors.textTertiary}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {(filterCategory || filterType) && (
          <TouchableOpacity onPress={() => { setFilterCategory(''); setFilterType(''); }}>
            <View style={[styles.filterBadge, { backgroundColor: colors.primary }]}>
              <Ionicons name="close" size={12} color="#fff" />
            </View>
          </TouchableOpacity>
        )}
        <TouchableOpacity testID="filter-btn" onPress={() => setShowFilterModal(true)} style={[styles.filterBtn, { backgroundColor: colors.surfaceSecondary }]}>
          <Ionicons name="options" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={[styles.tabs, { borderBottomColor: colors.border }]}>
        {(['all', 'pending'] as const).map(tab => (
          <TouchableOpacity key={tab} testID={`tab-${tab}`} style={styles.tab} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, { color: activeTab === tab ? colors.primary : colors.textSecondary }]}>
              {tab === 'all' ? `All (${total})` : 'Pending Review'}
            </Text>
            {activeTab === tab && <View style={[styles.tabUnderline, { backgroundColor: colors.primary }]} />}
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          testID="transactions-list"
          data={transactions}
          keyExtractor={item => item.transaction_id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          onEndReached={() => { if (transactions.length < total) fetchTransactions(page + 1); }}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={52} color={colors.border} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No transactions</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Add your first transaction to get started</Text>
              <TouchableOpacity testID="add-first-tx-btn" style={[styles.emptyBtn, { backgroundColor: colors.primary }]} onPress={() => setShowAddModal(true)}>
                <Text style={styles.emptyBtnText}>Add Transaction</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity testID="add-transaction-fab" style={[styles.fab, { backgroundColor: colors.primary }]} onPress={() => setShowAddModal(true)}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add Modal */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Transaction</Text>
              <TouchableOpacity testID="close-add-tx" onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Description *</Text>
              <TextInput testID="tx-description" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="e.g. Tim Hortons Coffee" placeholderTextColor={colors.textTertiary} value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Amount (CAD) *</Text>
              <TextInput testID="tx-amount" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="0.00" placeholderTextColor={colors.textTertiary} keyboardType="decimal-pad" value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
              <View style={styles.typeRow}>
                {['debit', 'credit'].map(t => (
                  <TouchableOpacity key={t} testID={`type-${t}`} style={[styles.typeBtn, { backgroundColor: form.type === t ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, type: t }))}>
                    <Text style={[styles.typeBtnText, { color: form.type === t ? '#fff' : colors.text }]}>{t === 'debit' ? 'Expense' : 'Income'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category (optional — AI will auto-categorize)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity key={cat} testID={`cat-${cat}`} style={[styles.catChip, { backgroundColor: form.category === cat ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, category: f.category === cat ? '' : cat }))}>
                    <Text style={[styles.catText, { color: form.category === cat ? '#fff' : colors.text }]}>{cat}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Merchant</Text>
              <TextInput testID="tx-merchant" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="e.g. Tim Hortons" placeholderTextColor={colors.textTertiary} value={form.merchant} onChangeText={v => setForm(f => ({ ...f, merchant: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Notes</Text>
              <TextInput testID="tx-notes" style={[styles.input, styles.textArea, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="Optional notes..." placeholderTextColor={colors.textTertiary} multiline numberOfLines={3} value={form.notes} onChangeText={v => setForm(f => ({ ...f, notes: v }))} />
              <TouchableOpacity testID="submit-add-tx" style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]} onPress={handleAddSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Add Transaction</Text>}
              </TouchableOpacity>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Filter Modal */}
      <Modal visible={showFilterModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Filters</Text>
              <TouchableOpacity onPress={() => setShowFilterModal(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
            <View style={styles.typeRow}>
              {['', 'debit', 'credit'].map(t => (
                <TouchableOpacity key={t} style={[styles.typeBtn, { backgroundColor: filterType === t ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setFilterType(t)}>
                  <Text style={[styles.typeBtnText, { color: filterType === t ? '#fff' : colors.text }]}>{t === '' ? 'All' : t === 'debit' ? 'Expense' : 'Income'}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
            <ScrollView style={{ maxHeight: 200 }}>
              {['', ...CATEGORIES].map(cat => (
                <TouchableOpacity key={cat} style={[styles.filterOption, { borderBottomColor: colors.border }]} onPress={() => { setFilterCategory(cat); setShowFilterModal(false); }}>
                  <Text style={[styles.filterOptionText, { color: filterCategory === cat ? colors.primary : colors.text }]}>{cat === '' ? 'All Categories' : cat}</Text>
                  {filterCategory === cat && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBar: { flexDirection: 'row', alignItems: 'center', margin: 12, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  searchInput: { flex: 1, fontSize: 15 },
  filterBadge: { width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  filterBtn: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 16 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, position: 'relative' },
  tabText: { fontSize: 14, fontWeight: '600' },
  tabUnderline: { position: 'absolute', bottom: 0, left: 16, right: 16, height: 2, borderRadius: 1 },
  list: { padding: 12, gap: 8 },
  txCard: { borderRadius: 14, borderWidth: 1, padding: 12 },
  txRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  txIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  txEmoji: { fontSize: 20 },
  txMain: { flex: 1, gap: 4 },
  txDesc: { fontSize: 15, fontWeight: '500' },
  txMeta: { fontSize: 12 },
  txRight: { alignItems: 'flex-end', gap: 6 },
  txAmount: { fontSize: 15, fontWeight: '700' },
  txActions: { flexDirection: 'row', gap: 6 },
  actionBtn: { width: 28, height: 28, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 48, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySubtitle: { fontSize: 14, textAlign: 'center' },
  emptyBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24, marginTop: 8 },
  emptyBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 8 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  textArea: { height: 80, textAlignVertical: 'top' },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeBtn: { flex: 1, borderRadius: 10, borderWidth: 1, paddingVertical: 10, alignItems: 'center' },
  typeBtnText: { fontWeight: '600', fontSize: 14 },
  catScroll: { marginBottom: 4 },
  catChip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8, marginTop: 4 },
  catText: { fontSize: 13, fontWeight: '500' },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  filterOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1 },
  filterOptionText: { fontSize: 15 },
});
