import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Modal,
  TextInput, ScrollView, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../utils/api';
import { formatCAD } from '../../utils/formatters';

interface Account {
  account_id: string;
  name: string;
  institution: string;
  type: string;
  balance: number;
  currency: string;
  color: string;
  notes: string;
  last_updated: string;
  tx_count: number;
}

interface Transaction {
  transaction_id: string;
  description: string;
  amount: number;
  type: string;
  category: string;
  date: string;
  merchant: string;
}

const ACCOUNT_TYPES = [
  { value: 'checking', label: 'Chequing', icon: 'card' },
  { value: 'savings', label: 'Savings', icon: 'wallet' },
  { value: 'credit', label: 'Credit Card', icon: 'card-outline' },
  { value: 'investment', label: 'Investment', icon: 'trending-up' },
  { value: 'cash', label: 'Cash', icon: 'cash' },
];

const ACCOUNT_COLORS = [
  '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a',
  '#0891b2', '#d97706', '#dc2626', '#059669', '#6366f1',
];

function timeAgo(isoStr: string): string {
  if (!isoStr) return 'Never';
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoStr).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

function getTypeConfig(type: string) {
  return ACCOUNT_TYPES.find(t => t.value === type) || ACCOUNT_TYPES[0];
}

function AccountCard({ account, onPress, onEdit, onDelete, colors }: {
  account: Account;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  colors: any;
}) {
  const tc = getTypeConfig(account.type);
  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <View style={styles.cardTop}>
        <View style={[styles.cardIcon, { backgroundColor: account.color + '22' }]}>
          <Ionicons name={tc.icon as any} size={24} color={account.color} />
        </View>
        <View style={styles.cardInfo}>
          <Text style={[styles.cardName, { color: colors.text }]}>{account.name}</Text>
          <View style={styles.cardMeta}>
            {account.institution ? (
              <Text style={[styles.cardInstitution, { color: colors.textSecondary }]}>{account.institution}</Text>
            ) : null}
            <View style={[styles.typeBadge, { backgroundColor: account.color + '22' }]}>
              <Text style={[styles.typeBadgeText, { color: account.color }]}>{tc.label}</Text>
            </View>
          </View>
        </View>
        <View style={styles.cardActions}>
          <TouchableOpacity onPress={onEdit} style={[styles.miniBtn, { backgroundColor: colors.surfaceSecondary }]}>
            <Ionicons name="pencil" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={onDelete} style={[styles.miniBtn, { backgroundColor: colors.dangerLight }]}>
            <Ionicons name="trash-outline" size={14} color={colors.danger} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.cardDivider, { backgroundColor: colors.border }]} />

      <View style={styles.cardBottom}>
        <View>
          <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>Balance</Text>
          <Text style={[styles.balance, { color: account.balance >= 0 ? colors.text : colors.danger }]}>
            {account.balance < 0 ? '-' : ''}{formatCAD(Math.abs(account.balance))}
          </Text>
        </View>
        <View style={styles.cardStats}>
          <View style={styles.statItem}>
            <Ionicons name="swap-horizontal-outline" size={13} color={colors.textSecondary} />
            <Text style={[styles.statText, { color: colors.textSecondary }]}>{account.tx_count} txns</Text>
          </View>
          <View style={styles.statItem}>
            <Ionicons name="time-outline" size={13} color={colors.textTertiary} />
            <Text style={[styles.statText, { color: colors.textTertiary }]}>{timeAgo(account.last_updated)}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function AccountsScreen() {
  const { colors } = useTheme();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editAccount, setEditAccount] = useState<Account | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accountTxns, setAccountTxns] = useState<Transaction[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '', institution: '', type: 'checking', balance: '',
    currency: 'CAD', color: '#2563eb', notes: '',
  });

  const fetchAccounts = useCallback(async () => {
    try {
      const res = await apiGet('/api/accounts');
      setAccounts(res.accounts || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetchAccounts(); }, [fetchAccounts]);

  const openAdd = () => {
    setEditAccount(null);
    setForm({ name: '', institution: '', type: 'checking', balance: '', currency: 'CAD', color: '#2563eb', notes: '' });
    setShowAdd(true);
  };

  const openEdit = (acc: Account) => {
    setEditAccount(acc);
    setForm({
      name: acc.name, institution: acc.institution, type: acc.type,
      balance: String(acc.balance), currency: acc.currency, color: acc.color, notes: acc.notes || '',
    });
    setShowAdd(true);
  };

  const handleDelete = (acc: Account) => {
    Alert.alert('Delete Account', `Delete "${acc.name}"? This won't delete its transactions.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await apiDelete(`/api/accounts/${acc.account_id}`);
        fetchAccounts();
      }},
    ]);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(), institution: form.institution.trim(),
        type: form.type, balance: parseFloat(form.balance || '0'),
        currency: 'CAD', color: form.color, notes: form.notes,
      };
      if (editAccount) {
        await apiPatch(`/api/accounts/${editAccount.account_id}`, payload);
      } else {
        await apiPost('/api/accounts', payload);
      }
      setShowAdd(false);
      fetchAccounts();
    } catch (e) { console.error(e); }
    setSubmitting(false);
  };

  const openAccountTxns = async (acc: Account) => {
    setSelectedAccount(acc);
    setTxLoading(true);
    try {
      const res = await apiGet(`/api/transactions?account_id=${acc.account_id}&limit=50`);
      setAccountTxns(res.transactions || []);
    } catch (e) { console.error(e); }
    setTxLoading(false);
  };

  const totalBalance = accounts.reduce((s, a) => s + (a.type === 'credit' ? -Math.abs(a.balance) : a.balance), 0);
  const totalAssets = accounts.filter(a => a.type !== 'credit').reduce((s, a) => s + a.balance, 0);
  const totalLiabilities = accounts.filter(a => a.type === 'credit').reduce((s, a) => s + Math.abs(a.balance), 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      {/* Summary Header */}
      <View style={[styles.summaryCard, { backgroundColor: colors.primary }]}>
        <Text style={styles.summaryLabel}>Net Balance</Text>
        <Text style={styles.summaryAmount}>{formatCAD(totalBalance)}</Text>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Ionicons name="arrow-up-circle" size={14} color="rgba(255,255,255,0.8)" />
            <Text style={styles.summaryItemText}>Assets {formatCAD(totalAssets)}</Text>
          </View>
          <View style={[styles.summarySep]} />
          <View style={styles.summaryItem}>
            <Ionicons name="arrow-down-circle" size={14} color="rgba(255,255,255,0.8)" />
            <Text style={styles.summaryItemText}>Liabilities {formatCAD(totalLiabilities)}</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={accounts}
          keyExtractor={a => a.account_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchAccounts(); }} tintColor={colors.primary} />}
          renderItem={({ item }) => (
            <AccountCard
              account={item}
              colors={colors}
              onPress={() => openAccountTxns(item)}
              onEdit={() => openEdit(item)}
              onDelete={() => handleDelete(item)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="wallet-outline" size={56} color={colors.border} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No accounts yet</Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>Add a bank account, credit card, or wallet to track your balances</Text>
              <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: colors.primary }]} onPress={openAdd}>
                <Text style={styles.emptyBtnText}>Add First Account</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity style={[styles.fab, { backgroundColor: colors.primary }]} onPress={openAdd}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add / Edit Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{editAccount ? 'Edit Account' : 'Add Account'}</Text>
              <TouchableOpacity onPress={() => setShowAdd(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Account Name *</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                placeholder="e.g. TD Chequing"
                placeholderTextColor={colors.textTertiary}
                value={form.name}
                onChangeText={v => setForm(f => ({ ...f, name: v }))}
              />
              <Text style={[styles.label, { color: colors.textSecondary }]}>Institution</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                placeholder="e.g. TD Bank, Scotiabank"
                placeholderTextColor={colors.textTertiary}
                value={form.institution}
                onChangeText={v => setForm(f => ({ ...f, institution: v }))}
              />
              <Text style={[styles.label, { color: colors.textSecondary }]}>Account Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                {ACCOUNT_TYPES.map(t => (
                  <TouchableOpacity
                    key={t.value}
                    style={[styles.typeChip, {
                      backgroundColor: form.type === t.value ? colors.primary : colors.surfaceSecondary,
                      borderColor: form.type === t.value ? colors.primary : colors.border,
                    }]}
                    onPress={() => setForm(f => ({ ...f, type: t.value }))}
                  >
                    <Ionicons name={t.icon as any} size={14} color={form.type === t.value ? '#fff' : colors.textSecondary} />
                    <Text style={[styles.typeChipText, { color: form.type === t.value ? '#fff' : colors.text }]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Current Balance (CAD)</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                placeholder="0.00"
                placeholderTextColor={colors.textTertiary}
                keyboardType="decimal-pad"
                value={form.balance}
                onChangeText={v => setForm(f => ({ ...f, balance: v }))}
              />
              <Text style={[styles.label, { color: colors.textSecondary }]}>Colour</Text>
              <View style={styles.colorRow}>
                {ACCOUNT_COLORS.map(c => (
                  <TouchableOpacity
                    key={c}
                    style={[styles.colorDot, { backgroundColor: c, borderWidth: form.color === c ? 3 : 0, borderColor: colors.text }]}
                    onPress={() => setForm(f => ({ ...f, color: c }))}
                  />
                ))}
              </View>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                placeholder="Optional notes..."
                placeholderTextColor={colors.textTertiary}
                multiline
                numberOfLines={3}
                value={form.notes}
                onChangeText={v => setForm(f => ({ ...f, notes: v }))}
              />
              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>{editAccount ? 'Save Changes' : 'Add Account'}</Text>}
              </TouchableOpacity>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Account Transactions Modal */}
      <Modal visible={!!selectedAccount} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: colors.surface, maxHeight: '90%' }]}>
            <View style={styles.sheetHeader}>
              <View style={styles.txModalTitle}>
                {selectedAccount && (
                  <View style={[styles.txModalIcon, { backgroundColor: selectedAccount.color + '22' }]}>
                    <Ionicons name={getTypeConfig(selectedAccount.type).icon as any} size={18} color={selectedAccount.color} />
                  </View>
                )}
                <View>
                  <Text style={[styles.sheetTitle, { color: colors.text }]}>{selectedAccount?.name}</Text>
                  <Text style={[styles.txModalSub, { color: colors.textSecondary }]}>
                    {selectedAccount?.institution} · {formatCAD(selectedAccount?.balance || 0)}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setSelectedAccount(null)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Data freshness */}
            <View style={[styles.freshnessRow, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
              <Text style={[styles.freshnessText, { color: colors.textSecondary }]}>
                Last updated: {selectedAccount ? timeAgo(selectedAccount.last_updated) : '—'}
                {selectedAccount?.last_updated ? ` (${new Date(selectedAccount.last_updated).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })})` : ''}
              </Text>
            </View>

            {txLoading ? (
              <View style={[styles.center, { height: 200 }]}><ActivityIndicator color={colors.primary} /></View>
            ) : accountTxns.length === 0 ? (
              <View style={[styles.center, { height: 200 }]}>
                <Ionicons name="receipt-outline" size={40} color={colors.border} />
                <Text style={[{ color: colors.textSecondary, marginTop: 8, fontSize: 14 }]}>No transactions for this account</Text>
                <Text style={[{ color: colors.textTertiary, marginTop: 4, fontSize: 12, textAlign: 'center', paddingHorizontal: 24 }]}>Assign transactions to this account when adding them</Text>
              </View>
            ) : (
              <FlatList
                data={accountTxns}
                keyExtractor={t => t.transaction_id}
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, gap: 8 }}
                renderItem={({ item }) => (
                  <View style={[styles.txRow, { backgroundColor: colors.surfaceSecondary, borderRadius: 12, padding: 12 }]}>
                    <View style={[styles.txIcon, { backgroundColor: colors.surface }]}>
                      <Text style={{ fontSize: 18 }}>{'💳'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[{ fontSize: 14, fontWeight: '500', color: colors.text }]} numberOfLines={1}>{item.description}</Text>
                      <Text style={[{ fontSize: 12, color: colors.textSecondary }]}>{item.category} · {new Date(item.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</Text>
                    </View>
                    <Text style={[{ fontSize: 15, fontWeight: '700', color: item.type === 'credit' ? colors.success : colors.text }]}>
                      {item.type === 'credit' ? '+' : '-'}{formatCAD(item.amount)}
                    </Text>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  summaryCard: { margin: 16, borderRadius: 20, padding: 20 },
  summaryLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '500', marginBottom: 4 },
  summaryAmount: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: -0.5, marginBottom: 12 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summaryItemText: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '500' },
  summarySep: { width: 1, height: 16, backgroundColor: 'rgba(255,255,255,0.3)' },
  list: { padding: 16, gap: 12, paddingBottom: 100 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  cardInfo: { flex: 1, gap: 4 },
  cardName: { fontSize: 16, fontWeight: '700' },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  cardInstitution: { fontSize: 13 },
  typeBadge: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  typeBadgeText: { fontSize: 11, fontWeight: '600' },
  cardActions: { flexDirection: 'row', gap: 6 },
  miniBtn: { width: 30, height: 30, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cardDivider: { height: 1, marginVertical: 12 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  balanceLabel: { fontSize: 12, marginBottom: 2 },
  balance: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  cardStats: { alignItems: 'flex-end', gap: 4 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { fontSize: 12 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 32 },
  empty: { alignItems: 'center', padding: 40, gap: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  emptyBody: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyBtn: { marginTop: 8, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 8 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  sheetTitle: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 14 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  textArea: { height: 80, textAlignVertical: 'top' },
  typeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, marginTop: 4 },
  typeChipText: { fontSize: 13, fontWeight: '500' },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  colorDot: { width: 32, height: 32, borderRadius: 16 },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  txModalTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  txModalIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  txModalSub: { fontSize: 13, marginTop: 1 },
  freshnessRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, marginHorizontal: 0, marginBottom: 12 },
  freshnessText: { fontSize: 12, flex: 1 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  txIcon: { width: 38, height: 38, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
});
