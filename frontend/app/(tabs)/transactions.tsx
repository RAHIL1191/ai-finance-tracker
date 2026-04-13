import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  TextInput, Modal, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl, Alert, ScrollView,
  useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect, Text as SvgText, G, Line } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../utils/api';
import { formatCAD, formatShortDate, CATEGORIES, CATEGORY_ICONS } from '../../utils/formatters';

interface Transaction {
  transaction_id: string; description: string; category: string;
  amount: number; type: string; date: string; merchant: string;
  status: string; notes: string; account_id?: string;
}

interface Account { account_id: string; name: string; color: string; type: string; }

interface MonthlyData {
  month: string; label: string; full_label: string;
  income: number; expense: number; net: number;
}

interface DailyData { [date: string]: { income: number; expense: number } }

function StatusBadge({ status, colors }: { status: string; colors: any }) {
  const cfg: Record<string, { label: string; bg: string; text: string }> = {
    confirmed: { label: 'Confirmed', bg: colors.successLight, text: colors.success },
    pending_review: { label: 'Pending', bg: colors.warningLight, text: colors.warning },
    rejected: { label: 'Rejected', bg: colors.dangerLight, text: colors.danger },
  };
  const c = cfg[status] || cfg['confirmed'];
  return (
    <View style={{ backgroundColor: c.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 }}>
      <Text style={{ color: c.text, fontSize: 11, fontWeight: '600' }}>{c.label}</Text>
    </View>
  );
}

// ─── CASHFLOW CHART (SVG Bar Chart) ─────────────────────────────────────────
function CashflowChart({ data, colors }: { data: MonthlyData[]; colors: any }) {
  const { width: screenW } = useWindowDimensions();
  if (!data.length) return (
    <View style={cfStyles.center}><Text style={{ color: colors.textSecondary }}>No data available</Text></View>
  );

  const chartW = Math.max(screenW - 32, data.length * 64);
  const chartH = 200;
  const padTop = 24; const padBottom = 36; const padLeft = 52; const padRight = 16;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;
  const barGroupW = plotW / data.length;
  const bw = Math.min(barGroupW * 0.38, 20);
  const maxVal = Math.max(...data.flatMap(d => [d.income, d.expense]), 1);

  const yTicks = 4;
  const yStep = maxVal / yTicks;

  return (
    <View>
      <View style={[cfStyles.legendRow]}>
        <View style={cfStyles.legendItem}><View style={[cfStyles.legendDot, { backgroundColor: '#10B981' }]} /><Text style={[cfStyles.legendText, { color: colors.textSecondary }]}>Income</Text></View>
        <View style={cfStyles.legendItem}><View style={[cfStyles.legendDot, { backgroundColor: '#EF4444' }]} /><Text style={[cfStyles.legendText, { color: colors.textSecondary }]}>Expense</Text></View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Svg width={chartW} height={chartH}>
          {/* Y-axis grid lines + labels */}
          {Array.from({ length: yTicks + 1 }).map((_, i) => {
            const val = yStep * i;
            const y = padTop + plotH - (val / maxVal) * plotH;
            return (
              <G key={i}>
                <Line x1={padLeft} y1={y} x2={chartW - padRight} y2={y} stroke={colors.border} strokeWidth={0.5} />
                <SvgText x={padLeft - 4} y={y + 4} textAnchor="end" fontSize={9} fill={colors.textTertiary}>
                  {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val.toFixed(0)}
                </SvgText>
              </G>
            );
          })}

          {/* Bars */}
          {data.map((item, i) => {
            const cx = padLeft + i * barGroupW + barGroupW / 2;
            const incH = (item.income / maxVal) * plotH;
            const expH = (item.expense / maxVal) * plotH;
            return (
              <G key={item.month}>
                <Rect x={cx - bw - 2} y={padTop + plotH - incH} width={bw} height={Math.max(incH, 1)} fill="#10B981" rx={3} />
                <Rect x={cx + 2} y={padTop + plotH - expH} width={bw} height={Math.max(expH, 1)} fill="#EF4444" rx={3} />
                <SvgText x={cx} y={chartH - 4} textAnchor="middle" fontSize={9} fill={colors.textSecondary}>{item.label}</SvgText>
              </G>
            );
          })}
        </Svg>
      </ScrollView>
    </View>
  );
}

// ─── CASHFLOW CALENDAR ────────────────────────────────────────────────────────
function CashflowCalendar({ daily, calMonth, calYear, onPrevMonth, onNextMonth, colors }: {
  daily: DailyData; calMonth: number; calYear: number;
  onPrevMonth: () => void; onNextMonth: () => void; colors: any;
}) {
  const monthLabel = new Date(calYear, calMonth - 1, 1).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstDayOfWeek = new Date(calYear, calMonth - 1, 1).getDay(); // 0=Sun
  const todayStr = new Date().toISOString().slice(0, 10);
  const maxExpense = Math.max(...Object.values(daily).map(d => d.expense), 1);

  const cells: Array<{ day: number | null; date: string | null }> = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push({ day: null, date: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, date });
  }

  return (
    <View>
      <View style={cfStyles.calHeader}>
        <TouchableOpacity onPress={onPrevMonth} style={cfStyles.calNavBtn}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[cfStyles.calMonthLabel, { color: colors.text }]}>{monthLabel}</Text>
        <TouchableOpacity onPress={onNextMonth} style={cfStyles.calNavBtn}>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>
      <View style={cfStyles.calWeekRow}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
          <Text key={d} style={[cfStyles.calWeekLabel, { color: colors.textTertiary }]}>{d}</Text>
        ))}
      </View>
      <View style={cfStyles.calGrid}>
        {cells.map((cell, i) => {
          if (!cell.day || !cell.date) return <View key={i} style={cfStyles.calCell} />;
          const dayData = daily[cell.date];
          const expense = dayData?.expense || 0;
          const income = dayData?.income || 0;
          const intensity = expense > 0 ? Math.min(0.9, expense / maxExpense) : 0;
          const isToday = cell.date === todayStr;
          return (
            <View key={i} style={[
              cfStyles.calCell,
              { backgroundColor: expense > 0 ? `rgba(239,68,68,${intensity * 0.3 + 0.05})` : 'transparent' },
              isToday && { borderWidth: 1.5, borderColor: colors.primary, borderRadius: 8 },
            ]}>
              <Text style={[cfStyles.calDayNum, { color: isToday ? colors.primary : colors.text, fontWeight: isToday ? '700' : '400' }]}>{cell.day}</Text>
              {expense > 0 && <Text style={cfStyles.calExpense} numberOfLines={1}>{expense >= 1000 ? `$${(expense / 1000).toFixed(1)}k` : `$${expense.toFixed(0)}`}</Text>}
              {income > 0 && expense === 0 && <Text style={cfStyles.calIncome} numberOfLines={1}>{income >= 1000 ? `+${(income / 1000).toFixed(1)}k` : `+${income.toFixed(0)}`}</Text>}
            </View>
          );
        })}
      </View>
      <View style={[cfStyles.calLegend, { borderTopColor: colors.border }]}>
        <View style={cfStyles.legendItem}><View style={[cfStyles.legendDot, { backgroundColor: 'rgba(239,68,68,0.5)' }]} /><Text style={{ color: colors.textSecondary, fontSize: 11 }}>Expense</Text></View>
        <View style={cfStyles.legendItem}><View style={[cfStyles.legendDot, { backgroundColor: '#10B981' }]} /><Text style={{ color: colors.textSecondary, fontSize: 11 }}>Income</Text></View>
      </View>
    </View>
  );
}

// ─── MONTHLY STATS ────────────────────────────────────────────────────────────
function MonthlyStats({ data, colors }: { data: MonthlyData[]; colors: any }) {
  const reversed = [...data].reverse();
  const maxVal = Math.max(...data.flatMap(d => [d.income, d.expense]), 1);
  return (
    <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
      {reversed.map(item => (
        <View key={item.month} style={[cfStyles.monthRow, { borderBottomColor: colors.border }]}>
          <View style={cfStyles.monthLeft}>
            <Text style={[cfStyles.monthLabel, { color: colors.text }]}>{item.full_label}</Text>
            <Text style={[cfStyles.monthNet, { color: item.net >= 0 ? colors.success : colors.danger }]}>
              Net: {item.net >= 0 ? '+' : ''}{formatCAD(item.net)}
            </Text>
          </View>
          <View style={cfStyles.monthBars}>
            <View style={cfStyles.barRow}>
              <Text style={[cfStyles.barLabel, { color: colors.textSecondary }]}>Income</Text>
              <View style={[cfStyles.barTrack, { backgroundColor: colors.surfaceSecondary }]}>
                <View style={[cfStyles.barFill, { width: `${(item.income / maxVal) * 100}%`, backgroundColor: '#10B981' }]} />
              </View>
              <Text style={[cfStyles.barAmt, { color: colors.text }]}>{formatCAD(item.income)}</Text>
            </View>
            <View style={cfStyles.barRow}>
              <Text style={[cfStyles.barLabel, { color: colors.textSecondary }]}>Expense</Text>
              <View style={[cfStyles.barTrack, { backgroundColor: colors.surfaceSecondary }]}>
                <View style={[cfStyles.barFill, { width: `${(item.expense / maxVal) * 100}%`, backgroundColor: '#EF4444' }]} />
              </View>
              <Text style={[cfStyles.barAmt, { color: colors.text }]}>{formatCAD(item.expense)}</Text>
            </View>
          </View>
        </View>
      ))}
      <View style={{ height: 80 }} />
    </ScrollView>
  );
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────
export default function TransactionsScreen() {
  const { colors } = useTheme();
  const [mainTab, setMainTab] = useState<'transactions' | 'cashflow'>('transactions');
  // Transactions state
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [txSubTab, setTxSubTab] = useState<'all' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterAccount, setFilterAccount] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [form, setForm] = useState({ description: '', amount: '', type: 'debit', category: '', merchant: '', notes: '', account_id: '' });
  const [submitting, setSubmitting] = useState(false);
  // Cashflow state
  const [cfTab, setCfTab] = useState<'chart' | 'calendar' | 'monthly'>('chart');
  const [cfLoading, setCfLoading] = useState(false);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [dailyData, setDailyData] = useState<DailyData>({});
  const [calMonth, setCalMonth] = useState(new Date().getMonth() + 1);
  const [calYear, setCalYear] = useState(new Date().getFullYear());

  const hasActiveFilters = !!(filterCategory || filterType || filterAccount || dateFrom || dateTo);

  const fetchTransactions = useCallback(async (p = 1, reset = false) => {
    try {
      let url = `/api/transactions?page=${p}&limit=25`;
      if (txSubTab === 'pending') url += '&status=pending_review';
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (filterCategory) url += `&category=${encodeURIComponent(filterCategory)}`;
      if (filterType) url += `&type=${filterType}`;
      if (filterAccount) url += `&account_id=${filterAccount}`;
      if (dateFrom) url += `&start_date=${dateFrom}`;
      if (dateTo) url += `&end_date=${dateTo}`;
      const res = await apiGet(url);
      if (reset || p === 1) setTransactions(res.transactions || []);
      else setTransactions(prev => [...prev, ...(res.transactions || [])]);
      setTotal(res.total || 0);
      setPage(p);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, [txSubTab, search, filterCategory, filterType, filterAccount, dateFrom, dateTo]);

  const fetchCashflow = useCallback(async (ym?: string) => {
    setCfLoading(true);
    try {
      let url = '/api/cashflow?months=12';
      if (ym) url += `&calendar_month=${ym}`;
      const res = await apiGet(url);
      setMonthlyData(res.monthly || []);
      setDailyData(res.daily || {});
    } catch (e) { console.error(e); }
    setCfLoading(false);
  }, []);

  const fetchAccounts = useCallback(async () => {
    try { const res = await apiGet('/api/accounts'); setAccounts(res.accounts || []); } catch {}
  }, []);

  useEffect(() => { setLoading(true); fetchTransactions(1, true); }, [fetchTransactions]);
  useEffect(() => { fetchAccounts(); }, [fetchAccounts]);
  useEffect(() => {
    if (mainTab === 'cashflow') fetchCashflow(`${calYear}-${String(calMonth).padStart(2, '0')}`);
  }, [mainTab, calYear, calMonth, fetchCashflow]);

  const handlePrevMonth = () => {
    if (calMonth === 1) { setCalMonth(12); setCalYear(y => y - 1); }
    else setCalMonth(m => m - 1);
  };
  const handleNextMonth = () => {
    if (calMonth === 12) { setCalMonth(1); setCalYear(y => y + 1); }
    else setCalMonth(m => m + 1);
  };

  const handleApprove = async (id: string) => { await apiPost(`/api/transactions/${id}/approve`, {}); fetchTransactions(1, true); };
  const handleReject = async (id: string) => { await apiPost(`/api/transactions/${id}/reject`, {}); fetchTransactions(1, true); };
  const handleDelete = (id: string) => {
    Alert.alert('Delete Transaction', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await apiDelete(`/api/transactions/${id}`); fetchTransactions(1, true); } },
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
        account_id: form.account_id || undefined,
        date: new Date().toISOString(),
      });
      setShowAddModal(false);
      setForm({ description: '', amount: '', type: 'debit', category: '', merchant: '', notes: '', account_id: '' });
      fetchTransactions(1, true);
    } catch (e) { console.error(e); }
    setSubmitting(false);
  };

  const clearFilters = () => { setFilterCategory(''); setFilterType(''); setFilterAccount(''); setDateFrom(''); setDateTo(''); };

  const renderItem = ({ item }: { item: Transaction }) => (
    <View style={[styles.txCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.txRow}>
        <View style={[styles.txIcon, { backgroundColor: colors.surfaceSecondary }]}>
          <Text style={styles.txEmoji}>{CATEGORY_ICONS[item.category] || '📌'}</Text>
        </View>
        <View style={styles.txMain}>
          <Text style={[styles.txDesc, { color: colors.text }]} numberOfLines={1}>{item.description}</Text>
          <Text style={[styles.txMeta, { color: colors.textSecondary }]}>{item.category} · {formatShortDate(item.date)}</Text>
          {item.account_id && accounts.find(a => a.account_id === item.account_id) && (
            <Text style={[styles.txAccount, { color: colors.textTertiary }]}>
              {accounts.find(a => a.account_id === item.account_id)?.name}
            </Text>
          )}
          <StatusBadge status={item.status} colors={colors} />
        </View>
        <View style={styles.txRight}>
          <Text style={[styles.txAmount, { color: item.type === 'credit' ? colors.success : colors.text }]}>
            {item.type === 'credit' ? '+' : '-'}{formatCAD(item.amount)}
          </Text>
          <View style={styles.txActions}>
            {item.status === 'pending_review' && (
              <>
                <TouchableOpacity onPress={() => handleApprove(item.transaction_id)} style={[styles.actionBtn, { backgroundColor: colors.successLight }]}>
                  <Ionicons name="checkmark" size={14} color={colors.success} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleReject(item.transaction_id)} style={[styles.actionBtn, { backgroundColor: colors.dangerLight }]}>
                  <Ionicons name="close" size={14} color={colors.danger} />
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity onPress={() => handleDelete(item.transaction_id)} style={[styles.actionBtn, { backgroundColor: colors.dangerLight }]}>
              <Ionicons name="trash-outline" size={14} color={colors.danger} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      {/* Main Tab Switcher */}
      <View style={[styles.mainTabBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {(['transactions', 'cashflow'] as const).map(tab => (
          <TouchableOpacity key={tab} style={styles.mainTab} onPress={() => setMainTab(tab)}>
            <Text style={[styles.mainTabText, { color: mainTab === tab ? colors.primary : colors.textSecondary }]}>
              {tab === 'transactions' ? '💳 Transactions' : '📊 Cashflow'}
            </Text>
            {mainTab === tab && <View style={[styles.mainTabLine, { backgroundColor: colors.primary }]} />}
          </TouchableOpacity>
        ))}
      </View>

      {mainTab === 'transactions' ? (
        <>
          {/* Search + Filter Bar */}
          <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search" size={18} color={colors.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search transactions..."
              placeholderTextColor={colors.textTertiary}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
            {hasActiveFilters && (
              <TouchableOpacity onPress={clearFilters}>
                <View style={[styles.filterBadge, { backgroundColor: colors.danger }]}>
                  <Ionicons name="close" size={12} color="#fff" />
                </View>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => setShowFilterModal(true)} style={[styles.filterBtn, { backgroundColor: hasActiveFilters ? colors.primaryLight : colors.surfaceSecondary }]}>
              <Ionicons name="options" size={18} color={hasActiveFilters ? colors.primary : colors.primary} />
            </TouchableOpacity>
          </View>

          {/* Active filters chips */}
          {hasActiveFilters && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
              {filterAccount && accounts.find(a => a.account_id === filterAccount) && (
                <View style={[styles.chip, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="wallet" size={11} color={colors.primary} />
                  <Text style={[styles.chipText, { color: colors.primary }]}>{accounts.find(a => a.account_id === filterAccount)?.name}</Text>
                  <TouchableOpacity onPress={() => setFilterAccount('')}><Ionicons name="close" size={11} color={colors.primary} /></TouchableOpacity>
                </View>
              )}
              {filterType && (
                <View style={[styles.chip, { backgroundColor: colors.primaryLight }]}>
                  <Text style={[styles.chipText, { color: colors.primary }]}>{filterType === 'debit' ? 'Expense' : 'Income'}</Text>
                  <TouchableOpacity onPress={() => setFilterType('')}><Ionicons name="close" size={11} color={colors.primary} /></TouchableOpacity>
                </View>
              )}
              {(dateFrom || dateTo) && (
                <View style={[styles.chip, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="calendar" size={11} color={colors.primary} />
                  <Text style={[styles.chipText, { color: colors.primary }]}>{dateFrom || '...'} → {dateTo || '...'}</Text>
                  <TouchableOpacity onPress={() => { setDateFrom(''); setDateTo(''); }}><Ionicons name="close" size={11} color={colors.primary} /></TouchableOpacity>
                </View>
              )}
            </ScrollView>
          )}

          {/* Sub tabs */}
          <View style={[styles.subTabs, { borderBottomColor: colors.border }]}>
            {(['all', 'pending'] as const).map(tab => (
              <TouchableOpacity key={tab} style={styles.subTab} onPress={() => setTxSubTab(tab)}>
                <Text style={[styles.subTabText, { color: txSubTab === tab ? colors.primary : colors.textSecondary }]}>
                  {tab === 'all' ? `All (${total})` : 'Pending Review'}
                </Text>
                {txSubTab === tab && <View style={[styles.subTabLine, { backgroundColor: colors.primary }]} />}
              </TouchableOpacity>
            ))}
          </View>

          {loading ? (
            <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
          ) : (
            <FlatList
              data={transactions}
              keyExtractor={item => item.transaction_id}
              renderItem={renderItem}
              contentContainerStyle={styles.list}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchTransactions(1, true); }} tintColor={colors.primary} />}
              onEndReached={() => { if (transactions.length < total) fetchTransactions(page + 1); }}
              onEndReachedThreshold={0.3}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Ionicons name="receipt-outline" size={52} color={colors.border} />
                  <Text style={[styles.emptyTitle, { color: colors.text }]}>No transactions</Text>
                  <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>Add your first transaction to get started</Text>
                  <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: colors.primary }]} onPress={() => setShowAddModal(true)}>
                    <Text style={styles.emptyBtnText}>Add Transaction</Text>
                  </TouchableOpacity>
                </View>
              }
            />
          )}

          <TouchableOpacity style={[styles.fab, { backgroundColor: colors.primary }]} onPress={() => setShowAddModal(true)}>
            <Ionicons name="add" size={28} color="#fff" />
          </TouchableOpacity>
        </>
      ) : (
        /* CASHFLOW TAB */
        <View style={{ flex: 1 }}>
          {/* Cashflow sub-tabs */}
          <View style={[styles.cfSubBar, { borderBottomColor: colors.border }]}>
            {(['chart', 'calendar', 'monthly'] as const).map(tab => (
              <TouchableOpacity key={tab} style={styles.cfSubTab} onPress={() => setCfTab(tab)}>
                <Text style={[styles.cfSubText, { color: cfTab === tab ? colors.primary : colors.textSecondary }]}>
                  {tab === 'chart' ? '📈 Chart' : tab === 'calendar' ? '📅 Calendar' : '📋 Monthly'}
                </Text>
                {cfTab === tab && <View style={[styles.cfSubLine, { backgroundColor: colors.primary }]} />}
              </TouchableOpacity>
            ))}
          </View>

          {cfLoading ? (
            <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
          ) : (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.cfContent} showsVerticalScrollIndicator={false}>
              {cfTab === 'chart' && (
                <View style={[styles.cfCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.cfCardTitle, { color: colors.text }]}>Monthly Income vs Expenses</Text>
                  <Text style={[styles.cfCardSub, { color: colors.textSecondary }]}>Last 12 months</Text>
                  <CashflowChart data={monthlyData} colors={colors} />
                  {/* Summary row */}
                  {monthlyData.length > 0 && (() => {
                    const totInc = monthlyData.reduce((s, d) => s + d.income, 0);
                    const totExp = monthlyData.reduce((s, d) => s + d.expense, 0);
                    return (
                      <View style={[cfStyles.cfSummaryRow, { borderTopColor: colors.border }]}>
                        <View style={cfStyles.cfSummaryItem}>
                          <Text style={[cfStyles.cfSummaryLabel, { color: colors.textSecondary }]}>Total Income</Text>
                          <Text style={[cfStyles.cfSummaryAmt, { color: colors.success }]}>+{formatCAD(totInc)}</Text>
                        </View>
                        <View style={[cfStyles.cfSummarySep, { backgroundColor: colors.border }]} />
                        <View style={cfStyles.cfSummaryItem}>
                          <Text style={[cfStyles.cfSummaryLabel, { color: colors.textSecondary }]}>Total Expenses</Text>
                          <Text style={[cfStyles.cfSummaryAmt, { color: colors.danger }]}>-{formatCAD(totExp)}</Text>
                        </View>
                        <View style={[cfStyles.cfSummarySep, { backgroundColor: colors.border }]} />
                        <View style={cfStyles.cfSummaryItem}>
                          <Text style={[cfStyles.cfSummaryLabel, { color: colors.textSecondary }]}>Net</Text>
                          <Text style={[cfStyles.cfSummaryAmt, { color: (totInc - totExp) >= 0 ? colors.success : colors.danger }]}>
                            {(totInc - totExp) >= 0 ? '+' : ''}{formatCAD(totInc - totExp)}
                          </Text>
                        </View>
                      </View>
                    );
                  })()}
                </View>
              )}

              {cfTab === 'calendar' && (
                <View style={[styles.cfCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <CashflowCalendar
                    daily={dailyData}
                    calMonth={calMonth}
                    calYear={calYear}
                    onPrevMonth={handlePrevMonth}
                    onNextMonth={handleNextMonth}
                    colors={colors}
                  />
                </View>
              )}

              {cfTab === 'monthly' && (
                <View style={[styles.cfCard, { backgroundColor: colors.surface, borderColor: colors.border, flex: 1 }]}>
                  <Text style={[styles.cfCardTitle, { color: colors.text }]}>Monthly Breakdown</Text>
                  <Text style={[styles.cfCardSub, { color: colors.textSecondary }]}>Income, expenses & net by month</Text>
                  <MonthlyStats data={monthlyData} colors={colors} />
                </View>
              )}
            </ScrollView>
          )}
        </View>
      )}

      {/* Add Transaction Modal */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Add Transaction</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}><Ionicons name="close" size={24} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Description *</Text>
              <TextInput style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="e.g. Tim Hortons Coffee" placeholderTextColor={colors.textTertiary} value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Amount (CAD) *</Text>
              <TextInput style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="0.00" placeholderTextColor={colors.textTertiary} keyboardType="decimal-pad" value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v }))} />
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
              <View style={styles.typeRow}>
                {['debit', 'credit'].map(t => (
                  <TouchableOpacity key={t} style={[styles.typeBtn, { backgroundColor: form.type === t ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, type: t }))}>
                    <Text style={[styles.typeBtnText, { color: form.type === t ? '#fff' : colors.text }]}>{t === 'debit' ? 'Expense' : 'Income'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {accounts.length > 0 && (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Account (optional)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                    <TouchableOpacity
                      style={[styles.acctChip, { backgroundColor: !form.account_id ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]}
                      onPress={() => setForm(f => ({ ...f, account_id: '' }))}
                    >
                      <Text style={[styles.acctChipText, { color: !form.account_id ? '#fff' : colors.text }]}>None</Text>
                    </TouchableOpacity>
                    {accounts.map(a => (
                      <TouchableOpacity
                        key={a.account_id}
                        style={[styles.acctChip, { backgroundColor: form.account_id === a.account_id ? a.color : colors.surfaceSecondary, borderColor: colors.border }]}
                        onPress={() => setForm(f => ({ ...f, account_id: a.account_id }))}
                      >
                        <Text style={[styles.acctChipText, { color: form.account_id === a.account_id ? '#fff' : colors.text }]}>{a.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category (AI will auto-categorize)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity key={cat} style={[styles.catChip, { backgroundColor: form.category === cat ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, category: f.category === cat ? '' : cat }))}>
                    <Text style={[styles.catText, { color: form.category === cat ? '#fff' : colors.text }]}>{cat}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Merchant</Text>
              <TextInput style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="e.g. Tim Hortons" placeholderTextColor={colors.textTertiary} value={form.merchant} onChangeText={v => setForm(f => ({ ...f, merchant: v }))} />
              <TouchableOpacity style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]} onPress={handleAddSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Add Transaction</Text>}
              </TouchableOpacity>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Filter Modal */}
      <Modal visible={showFilterModal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: colors.surface, maxHeight: '90%' }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Filters</Text>
              <TouchableOpacity onPress={() => setShowFilterModal(false)}><Ionicons name="close" size={24} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
              <View style={styles.typeRow}>
                {[['', 'All'], ['debit', 'Expense'], ['credit', 'Income']].map(([v, l]) => (
                  <TouchableOpacity key={v} style={[styles.typeBtn, { flex: 1, backgroundColor: filterType === v ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setFilterType(v)}>
                    <Text style={[styles.typeBtnText, { color: filterType === v ? '#fff' : colors.text }]}>{l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {accounts.length > 0 && (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Account</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                    <TouchableOpacity style={[styles.acctChip, { backgroundColor: !filterAccount ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setFilterAccount('')}>
                      <Text style={[styles.acctChipText, { color: !filterAccount ? '#fff' : colors.text }]}>All Accounts</Text>
                    </TouchableOpacity>
                    {accounts.map(a => (
                      <TouchableOpacity key={a.account_id} style={[styles.acctChip, { backgroundColor: filterAccount === a.account_id ? a.color : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setFilterAccount(a.account_id)}>
                        <Text style={[styles.acctChipText, { color: filterAccount === a.account_id ? '#fff' : colors.text }]}>{a.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Date Range</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.dateHint, { color: colors.textTertiary }]}>From (YYYY-MM-DD)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                    placeholder="2025-01-01"
                    placeholderTextColor={colors.textTertiary}
                    value={dateFrom}
                    onChangeText={setDateFrom}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.dateHint, { color: colors.textTertiary }]}>To (YYYY-MM-DD)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                    placeholder="2025-12-31"
                    placeholderTextColor={colors.textTertiary}
                    value={dateTo}
                    onChangeText={setDateTo}
                  />
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
              <ScrollView style={{ maxHeight: 160 }}>
                {['', ...CATEGORIES].map(cat => (
                  <TouchableOpacity key={cat} style={[styles.filterOption, { borderBottomColor: colors.border }]} onPress={() => { setFilterCategory(cat); setShowFilterModal(false); }}>
                    <Text style={[styles.filterOptionText, { color: filterCategory === cat ? colors.primary : colors.text }]}>{cat === '' ? 'All Categories' : cat}</Text>
                    {filterCategory === cat && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <TouchableOpacity style={[styles.typeBtn, { flex: 1, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => { clearFilters(); setShowFilterModal(false); }}>
                  <Text style={[styles.typeBtnText, { color: colors.text }]}>Clear All</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.typeBtn, { flex: 1, backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => setShowFilterModal(false)}>
                  <Text style={[styles.typeBtnText, { color: '#fff' }]}>Apply</Text>
                </TouchableOpacity>
              </View>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mainTabBar: { flexDirection: 'row', borderBottomWidth: 1 },
  mainTab: { flex: 1, alignItems: 'center', paddingVertical: 12, position: 'relative' },
  mainTabText: { fontSize: 14, fontWeight: '600' },
  mainTabLine: { position: 'absolute', bottom: 0, left: 20, right: 20, height: 2.5, borderRadius: 2 },
  searchBar: { flexDirection: 'row', alignItems: 'center', margin: 12, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  searchInput: { flex: 1, fontSize: 15 },
  filterBadge: { width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  filterBtn: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  chipScroll: { maxHeight: 36, marginBottom: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  chipText: { fontSize: 12, fontWeight: '500' },
  subTabs: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 16 },
  subTab: { flex: 1, alignItems: 'center', paddingVertical: 10, position: 'relative' },
  subTabText: { fontSize: 14, fontWeight: '600' },
  subTabLine: { position: 'absolute', bottom: 0, left: 16, right: 16, height: 2, borderRadius: 1 },
  list: { padding: 12, gap: 8, paddingBottom: 100 },
  txCard: { borderRadius: 14, borderWidth: 1, padding: 12 },
  txRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  txIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  txEmoji: { fontSize: 20 },
  txMain: { flex: 1, gap: 4 },
  txDesc: { fontSize: 15, fontWeight: '500' },
  txMeta: { fontSize: 12 },
  txAccount: { fontSize: 11 },
  txRight: { alignItems: 'flex-end', gap: 6 },
  txAmount: { fontSize: 15, fontWeight: '700' },
  txActions: { flexDirection: 'row', gap: 6 },
  actionBtn: { width: 28, height: 28, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  empty: { alignItems: 'center', padding: 48, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyBody: { fontSize: 14, textAlign: 'center' },
  emptyBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24, marginTop: 8 },
  emptyBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 8 },
  cfSubBar: { flexDirection: 'row', borderBottomWidth: 1 },
  cfSubTab: { flex: 1, alignItems: 'center', paddingVertical: 10, position: 'relative' },
  cfSubText: { fontSize: 13, fontWeight: '600' },
  cfSubLine: { position: 'absolute', bottom: 0, left: 10, right: 10, height: 2, borderRadius: 1 },
  cfContent: { padding: 12, paddingBottom: 80 },
  cfCard: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 12 },
  cfCardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  cfCardSub: { fontSize: 12, marginBottom: 16 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  sheetTitle: { fontSize: 18, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeBtn: { flex: 1, borderRadius: 10, borderWidth: 1, paddingVertical: 10, alignItems: 'center' },
  typeBtnText: { fontWeight: '600', fontSize: 14 },
  acctChip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8, marginTop: 4 },
  acctChipText: { fontSize: 13, fontWeight: '500' },
  catScroll: { marginBottom: 4 },
  catChip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8, marginTop: 4 },
  catText: { fontSize: 13, fontWeight: '500' },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  filterOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1 },
  filterOptionText: { fontSize: 15 },
  dateHint: { fontSize: 11, marginBottom: 4 },
});

const cfStyles = StyleSheet.create({
  center: { justifyContent: 'center', alignItems: 'center', padding: 40 },
  legendRow: { flexDirection: 'row', gap: 16, marginBottom: 12, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  calNavBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 10 },
  calMonthLabel: { fontSize: 16, fontWeight: '700' },
  calWeekRow: { flexDirection: 'row', marginBottom: 8 },
  calWeekLabel: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', padding: 2 },
  calDayNum: { fontSize: 12 },
  calExpense: { fontSize: 8, color: '#EF4444', fontWeight: '600' },
  calIncome: { fontSize: 8, color: '#10B981', fontWeight: '600' },
  calLegend: { flexDirection: 'row', gap: 16, justifyContent: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  monthRow: { paddingVertical: 14, borderBottomWidth: 1, gap: 8 },
  monthLeft: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthLabel: { fontSize: 14, fontWeight: '600' },
  monthNet: { fontSize: 13, fontWeight: '700' },
  monthBars: { gap: 6 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { fontSize: 11, width: 48 },
  barTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, minWidth: 4 },
  barAmt: { fontSize: 11, width: 68, textAlign: 'right', fontWeight: '500' },
  cfSummaryRow: { flexDirection: 'row', marginTop: 16, paddingTop: 16, borderTopWidth: 1 },
  cfSummaryItem: { flex: 1, alignItems: 'center' },
  cfSummaryLabel: { fontSize: 11, marginBottom: 4 },
  cfSummaryAmt: { fontSize: 14, fontWeight: '700' },
  cfSummarySep: { width: 1, marginHorizontal: 8 },
});
