import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, RefreshControl, useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PieChart } from 'react-native-gifted-charts';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { apiGet, apiPost } from '../../utils/api';
import { formatCAD, formatShortDate, daysUntil, CATEGORY_ICONS } from '../../utils/formatters';

interface Transaction { transaction_id: string; description: string; category: string; amount: number; type: string; date: string; merchant: string; }
interface Bill { bill_id: string; name: string; amount: number; due_date: string; status: string; category: string; }
interface Insight { type: string; title: string; body: string; }

const INSIGHT_ICON: Record<string, any> = { warning: 'warning', tip: 'bulb', achievement: 'trophy' };
const INSIGHT_COLOR: Record<string, string> = { warning: '#F59E0B', tip: '#2563eb', achievement: '#10B981' };

export default function DashboardScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const [netWorth, setNetWorth] = useState<any>(null);
  const [cashFlow, setCashFlow] = useState<any>(null);
  const [spending, setSpending] = useState<any[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [upcomingBills, setUpcomingBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const [nwRes, analyticsRes, txRes, billsRes] = await Promise.all([
        apiGet('/api/networth'),
        apiGet('/api/analytics'),
        apiGet('/api/transactions?limit=5&status=confirmed'),
        apiGet('/api/bills?status=upcoming&limit=3'),
      ]);
      if (nwRes.snapshots?.length > 0) setNetWorth(nwRes.snapshots[0]);
      if (analyticsRes.spending_by_category) setSpending(analyticsRes.spending_by_category.slice(0, 5));
      if (analyticsRes.this_month) setCashFlow(analyticsRes.this_month);
      setRecentTx(txRes.transactions || []);
      setUpcomingBills(billsRes.bills || []);
    } catch (e) {
      console.error('Dashboard fetch error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchInsights = useCallback(async () => {
    setInsightsLoading(true);
    try {
      const res = await apiPost('/api/ai/insights', {});
      setInsights(res.insights || []);
    } catch {}
    setInsightsLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
    fetchInsights();
  }, [fetchAll, fetchInsights]);

  const onRefresh = () => { setRefreshing(true); fetchAll(); };

  const pieData = spending.map((s, i) => ({
    value: s.amount,
    color: colors.chartColors[i % colors.chartColors.length],
    text: s.category.split(' ')[0],
  }));

  const cardWidth = Math.min(width - 32, 500);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading your finances...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Welcome */}
        <Text style={[styles.greeting, { color: colors.textSecondary }]}>
          Good {getGreeting()}, {user?.name?.split(' ')[0] || 'there'} 👋
        </Text>

        {/* Net Worth Card */}
        <View testID="net-worth-card" style={[styles.card, styles.netWorthCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.nwLabel}>Total Net Worth</Text>
          <Text style={styles.nwAmount}>{formatCAD(netWorth?.net_worth || 0)}</Text>
          <View style={styles.nwRow}>
            <View>
              <Text style={styles.nwSubLabel}>Assets</Text>
              <Text style={styles.nwSubValue}>{formatCAD(netWorth ? sumObj(netWorth.assets) : 0)}</Text>
            </View>
            <View style={styles.nwDivider} />
            <View>
              <Text style={styles.nwSubLabel}>Liabilities</Text>
              <Text style={styles.nwSubValue}>{formatCAD(netWorth ? sumObj(netWorth.liabilities) : 0)}</Text>
            </View>
          </View>
          <TouchableOpacity testID="view-networth-btn" onPress={() => router.push('/networth')} style={styles.nwBtn}>
            <Text style={styles.nwBtnText}>View Details</Text>
            <Ionicons name="arrow-forward" size={14} color="rgba(255,255,255,0.8)" />
          </TouchableOpacity>
        </View>

        {/* Cash Flow Row */}
        <View style={styles.row}>
          <View testID="income-card" style={[styles.card, styles.halfCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.iconBadge, { backgroundColor: colors.successLight }]}>
              <Ionicons name="arrow-down-circle" size={20} color={colors.success} />
            </View>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Income</Text>
            <Text style={[styles.cardAmount, { color: colors.success }]}>{formatCAD(cashFlow?.income || 0)}</Text>
            <Text style={[styles.cardPeriod, { color: colors.textTertiary }]}>This month</Text>
          </View>
          <View testID="expense-card" style={[styles.card, styles.halfCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.iconBadge, { backgroundColor: colors.dangerLight }]}>
              <Ionicons name="arrow-up-circle" size={20} color={colors.danger} />
            </View>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Expenses</Text>
            <Text style={[styles.cardAmount, { color: colors.danger }]}>{formatCAD(cashFlow?.expense || 0)}</Text>
            <Text style={[styles.cardPeriod, { color: colors.textTertiary }]}>This month</Text>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          {[
            { label: 'Net Worth', icon: 'trending-up', route: '/networth', color: colors.primary },
            { label: 'Portfolio', icon: 'pie-chart', route: '/portfolio', color: '#8B5CF6' },
            { label: 'Budgets', icon: 'wallet', route: '/budgets', color: '#10B981' },
            { label: 'Settings', icon: 'settings', route: '/settings', color: colors.textSecondary },
          ].map((item) => (
            <TouchableOpacity
              key={item.label}
              testID={`quick-action-${item.label.toLowerCase()}`}
              style={[styles.quickBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => router.push(item.route as any)}
            >
              <Ionicons name={item.icon as any} size={22} color={item.color} />
              <Text style={[styles.quickLabel, { color: colors.textSecondary }]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Spending Ring */}
        {pieData.length > 0 && (
          <View testID="spending-chart" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Spending This Month</Text>
            <View style={styles.chartContainer}>
              <PieChart
                data={pieData}
                donut
                innerRadius={60}
                radius={90}
                centerLabelComponent={() => (
                  <View style={styles.chartCenter}>
                    <Text style={[styles.chartCenterAmount, { color: colors.text }]}>
                      {formatCAD(spending.reduce((s, x) => s + x.amount, 0))}
                    </Text>
                    <Text style={[styles.chartCenterLabel, { color: colors.textSecondary }]}>spent</Text>
                  </View>
                )}
              />
              <View style={styles.legend}>
                {spending.slice(0, 5).map((s, i) => (
                  <View key={s.category} style={styles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: colors.chartColors[i % colors.chartColors.length] }]} />
                    <Text style={[styles.legendLabel, { color: colors.text }]} numberOfLines={1}>{s.category}</Text>
                    <Text style={[styles.legendAmount, { color: colors.textSecondary }]}>{formatCAD(s.amount)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* AI Insights */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Insights</Text>
          <TouchableOpacity testID="refresh-insights-btn" onPress={fetchInsights} disabled={insightsLoading}>
            {insightsLoading
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <Ionicons name="refresh" size={20} color={colors.primary} />
            }
          </TouchableOpacity>
        </View>
        {insightsLoading && insights.length === 0 ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Generating insights...</Text>
          </View>
        ) : (
          insights.map((ins, i) => (
            <View key={i} testID={`insight-card-${i}`} style={[styles.insightCard, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: INSIGHT_COLOR[ins.type] || colors.primary }]}>
              <View style={[styles.insightIcon, { backgroundColor: (INSIGHT_COLOR[ins.type] || colors.primary) + '20' }]}>
                <Ionicons name={INSIGHT_ICON[ins.type] || 'bulb'} size={18} color={INSIGHT_COLOR[ins.type] || colors.primary} />
              </View>
              <View style={styles.insightContent}>
                <Text style={[styles.insightTitle, { color: colors.text }]}>{ins.title}</Text>
                <Text style={[styles.insightBody, { color: colors.textSecondary }]}>{ins.body}</Text>
              </View>
            </View>
          ))
        )}

        {/* Recent Transactions */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Transactions</Text>
          <TouchableOpacity testID="view-all-transactions-btn" onPress={() => router.push('/(tabs)/transactions')}>
            <Text style={[styles.seeAll, { color: colors.primary }]}>See all</Text>
          </TouchableOpacity>
        </View>
        <View testID="recent-transactions" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {recentTx.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={40} color={colors.border} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No transactions yet</Text>
            </View>
          ) : (
            recentTx.map((tx, i) => (
              <View key={tx.transaction_id} style={[styles.txRow, i < recentTx.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                <View style={[styles.txIcon, { backgroundColor: colors.surfaceSecondary }]}>
                  <Text style={styles.txEmoji}>{CATEGORY_ICONS[tx.category] || '📌'}</Text>
                </View>
                <View style={styles.txInfo}>
                  <Text style={[styles.txDesc, { color: colors.text }]} numberOfLines={1}>{tx.description}</Text>
                  <Text style={[styles.txMeta, { color: colors.textSecondary }]}>{tx.category} · {formatShortDate(tx.date)}</Text>
                </View>
                <Text style={[styles.txAmount, { color: tx.type === 'credit' ? colors.success : colors.text }]}>
                  {tx.type === 'credit' ? '+' : '-'}{formatCAD(tx.amount)}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Upcoming Bills */}
        {upcomingBills.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Bills</Text>
              <TouchableOpacity testID="view-all-bills-btn" onPress={() => router.push('/(tabs)/bills')}>
                <Text style={[styles.seeAll, { color: colors.primary }]}>See all</Text>
              </TouchableOpacity>
            </View>
            <View testID="upcoming-bills" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {upcomingBills.map((bill, i) => {
                const days = daysUntil(bill.due_date);
                return (
                  <View key={bill.bill_id} style={[styles.txRow, i < upcomingBills.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                    <View style={[styles.txIcon, { backgroundColor: colors.warningLight }]}>
                      <Ionicons name="calendar" size={20} color={colors.warning} />
                    </View>
                    <View style={styles.txInfo}>
                      <Text style={[styles.txDesc, { color: colors.text }]}>{bill.name}</Text>
                      <Text style={[styles.txMeta, { color: days <= 3 ? colors.danger : colors.textSecondary }]}>
                        Due in {days} day{days !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, { color: colors.warning }]}>{formatCAD(bill.amount)}</Text>
                  </View>
                );
              })}
            </View>
          </>
        )}
        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function sumObj(obj: Record<string, number> = {}): number {
  return Object.values(obj).reduce((a, b) => a + (b || 0), 0);
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 18) return 'afternoon';
  return 'evening';
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 14, marginTop: 8 },
  scroll: { padding: 16, gap: 12 },
  greeting: { fontSize: 14, marginBottom: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  netWorthCard: { padding: 20, borderWidth: 0, marginBottom: 4 },
  nwLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '500', marginBottom: 4 },
  nwAmount: { color: '#fff', fontSize: 32, fontWeight: '700', letterSpacing: -0.5, marginBottom: 16 },
  nwRow: { flexDirection: 'row', gap: 24, marginBottom: 16 },
  nwSubLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginBottom: 2 },
  nwSubValue: { color: '#fff', fontSize: 15, fontWeight: '600' },
  nwDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  nwBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  nwBtnText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', gap: 12 },
  halfCard: { flex: 1, borderWidth: 1, gap: 4 },
  iconBadge: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  cardLabel: { fontSize: 12, fontWeight: '500' },
  cardAmount: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  cardPeriod: { fontSize: 11 },
  quickActions: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 12, alignItems: 'center', gap: 6 },
  quickLabel: { fontSize: 11, fontWeight: '500' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  seeAll: { fontSize: 13, fontWeight: '600' },
  chartContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 12 },
  chartCenter: { alignItems: 'center' },
  chartCenterAmount: { fontSize: 13, fontWeight: '700' },
  chartCenterLabel: { fontSize: 11 },
  legend: { flex: 1, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 12 },
  legendAmount: { fontSize: 12 },
  insightCard: { borderRadius: 16, borderWidth: 1, borderLeftWidth: 4, padding: 16, flexDirection: 'row', gap: 12, marginBottom: 4 },
  insightIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  insightContent: { flex: 1 },
  insightTitle: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  insightBody: { fontSize: 13, lineHeight: 19 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  txIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  txEmoji: { fontSize: 18 },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 14, fontWeight: '500' },
  txMeta: { fontSize: 12, marginTop: 2 },
  txAmount: { fontSize: 14, fontWeight: '600' },
  emptyState: { alignItems: 'center', padding: 24, gap: 8 },
  emptyText: { fontSize: 14 },
});
