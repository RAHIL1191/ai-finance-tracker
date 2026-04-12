import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, RefreshControl, useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BarChart, LineChart, PieChart } from 'react-native-gifted-charts';
import { useTheme } from '../../context/ThemeContext';
import { apiGet } from '../../utils/api';
import { formatCAD, formatMonthYear } from '../../utils/formatters';

export default function AnalyticsScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'trends'>('overview');

  const fetch = useCallback(async () => {
    try {
      const res = await apiGet('/api/analytics');
      setAnalytics(res);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const chartWidth = Math.min(width - 32, 500);

  if (loading) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;

  const spendingByCategory = analytics?.spending_by_category || [];
  const monthlySummary = analytics?.monthly_summary || [];
  const thisMonth = analytics?.this_month || { income: 0, expense: 0 };

  const pieData = spendingByCategory.slice(0, 7).map((s: any, i: number) => ({
    value: s.amount,
    color: colors.chartColors[i % colors.chartColors.length],
    text: (s.amount / Math.max(spendingByCategory.reduce((a: number, x: any) => a + x.amount, 0), 1) * 100).toFixed(0) + '%',
    label: s.category,
  }));

  const barData = monthlySummary.slice(-6).flatMap((m: any) => [
    { value: m.income, frontColor: colors.success, label: formatMonthYear(m.month), spacing: 2, labelWidth: 50, labelTextStyle: { color: colors.textSecondary, fontSize: 10 } },
    { value: m.expense, frontColor: colors.danger },
  ]);

  const topCategories = spendingByCategory.slice(0, 5);
  const totalSpend = spendingByCategory.reduce((s: number, x: any) => s + x.amount, 0);
  const netCashFlow = thisMonth.income - thisMonth.expense;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetch(); }} tintColor={colors.primary} />} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Summary Cards */}
        <View style={styles.summaryRow}>
          <View testID="total-spend-card" style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="trending-down" size={20} color={colors.danger} />
            <Text style={[styles.summaryAmount, { color: colors.text }]}>{formatCAD(thisMonth.expense)}</Text>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Spent this month</Text>
          </View>
          <View testID="net-cashflow-card" style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="swap-vertical" size={20} color={netCashFlow >= 0 ? colors.success : colors.danger} />
            <Text style={[styles.summaryAmount, { color: netCashFlow >= 0 ? colors.success : colors.danger }]}>{formatCAD(netCashFlow)}</Text>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Net cash flow</Text>
          </View>
        </View>

        {/* Tabs */}
        <View style={[styles.tabs, { backgroundColor: colors.surfaceSecondary }]}>
          {(['overview', 'trends'] as const).map(tab => (
            <TouchableOpacity key={tab} testID={`analytics-tab-${tab}`} style={[styles.tab, activeTab === tab && { backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 }]} onPress={() => setActiveTab(tab)}>
              <Text style={[styles.tabText, { color: activeTab === tab ? colors.primary : colors.textSecondary }]}>{tab === 'overview' ? 'Overview' : 'Trends'}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {activeTab === 'overview' && (
          <>
            {/* Spending Breakdown Pie */}
            <View testID="spending-breakdown" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Spending Breakdown</Text>
              <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>This month</Text>
              {pieData.length > 0 ? (
                <>
                  <View style={styles.pieContainer}>
                    <PieChart
                      data={pieData}
                      donut
                      innerRadius={55}
                      radius={80}
                      showText
                      textColor={colors.text}
                      textSize={12}
                      centerLabelComponent={() => (
                        <View style={{ alignItems: 'center' }}>
                          <Text style={[{ fontSize: 12, fontWeight: '700', color: colors.text }]}>{formatCAD(totalSpend)}</Text>
                          <Text style={[{ fontSize: 10, color: colors.textSecondary }]}>total</Text>
                        </View>
                      )}
                    />
                  </View>
                  <View style={styles.legendGrid}>
                    {topCategories.map((cat: any, i: number) => (
                      <View key={cat.category} style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: colors.chartColors[i % colors.chartColors.length] }]} />
                        <Text style={[styles.legendCat, { color: colors.text }]} numberOfLines={1}>{cat.category}</Text>
                        <Text style={[styles.legendAmt, { color: colors.textSecondary }]}>{formatCAD(cat.amount)}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <View style={styles.emptyChart}>
                  <Ionicons name="pie-chart-outline" size={48} color={colors.border} />
                  <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No spending data for this month</Text>
                </View>
              )}
            </View>

            {/* Income vs Expense Bar */}
            <View testID="income-expense-chart" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Income vs Expenses</Text>
              <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>Last 6 months</Text>
              <View style={styles.barLegend}>
                <View style={styles.barLegendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
                  <Text style={[{ fontSize: 12, color: colors.textSecondary }]}>Income</Text>
                </View>
                <View style={styles.barLegendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
                  <Text style={[{ fontSize: 12, color: colors.textSecondary }]}>Expenses</Text>
                </View>
              </View>
              {barData.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <BarChart
                    data={barData}
                    barWidth={24}
                    spacing={20}
                    roundedTop
                    xAxisThickness={1}
                    yAxisThickness={0}
                    xAxisColor={colors.border}
                    yAxisTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
                    noOfSections={4}
                    maxValue={Math.max(...barData.map((d: any) => d.value), 1) * 1.2}
                    height={180}
                    width={Math.max(chartWidth - 32, barData.length * 30)}
                    hideRules
                    yAxisLabelPrefix="$"
                    formatYLabel={(v: string) => {
                      const n = parseFloat(v);
                      return n >= 1000 ? `${(n / 1000).toFixed(0)}k` : v;
                    }}
                  />
                </ScrollView>
              ) : (
                <View style={styles.emptyChart}>
                  <Ionicons name="bar-chart-outline" size={48} color={colors.border} />
                  <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No data available yet</Text>
                </View>
              )}
            </View>
          </>
        )}

        {activeTab === 'trends' && (
          <View testID="category-trends" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Category Trends</Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>Last 6 months</Text>
            {Object.keys(analytics?.category_trends || {}).length > 0 ? (
              (() => {
                const catTrends = analytics.category_trends;
                const cats = Object.keys(catTrends).slice(0, 4);
                const allMonths = [...new Set(cats.flatMap(c => Object.keys(catTrends[c])))].sort().slice(-6);
                return (
                  <>
                    <View style={styles.barLegend}>
                      {cats.map((c, i) => (
                        <View key={c} style={styles.barLegendItem}>
                          <View style={[styles.legendDot, { backgroundColor: colors.chartColors[i] }]} />
                          <Text style={[{ fontSize: 11, color: colors.textSecondary }]} numberOfLines={1}>{c.split(' ')[0]}</Text>
                        </View>
                      ))}
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <LineChart
                        data={cats[0] ? allMonths.map(m => ({ value: catTrends[cats[0]][m] || 0 })) : [{ value: 0 }]}
                        data2={cats[1] ? allMonths.map(m => ({ value: catTrends[cats[1]][m] || 0 })) : undefined}
                        data3={cats[2] ? allMonths.map(m => ({ value: catTrends[cats[2]][m] || 0 })) : undefined}
                        color={colors.chartColors[0]}
                        color2={colors.chartColors[1]}
                        color3={colors.chartColors[2]}
                        dataPointsColor={colors.chartColors[0]}
                        dataPointsColor2={colors.chartColors[1]}
                        dataPointsColor3={colors.chartColors[2]}
                        xAxisLabelTexts={allMonths.map(m => m.slice(5))}
                        xAxisTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
                        yAxisTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
                        xAxisThickness={1}
                        yAxisThickness={0}
                        xAxisColor={colors.border}
                        height={180}
                        width={Math.max(chartWidth - 32, allMonths.length * 60)}
                        curved
                        hideRules
                        noOfSections={4}
                      />
                    </ScrollView>
                  </>
                );
              })()
            ) : (
              <View style={styles.emptyChart}>
                <Ionicons name="analytics-outline" size={48} color={colors.border} />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>Add more transactions to see trends</Text>
              </View>
            )}
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16, gap: 12 },
  summaryRow: { flexDirection: 'row', gap: 12 },
  summaryCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 16, alignItems: 'center', gap: 6 },
  summaryAmount: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  summaryLabel: { fontSize: 12 },
  tabs: { flexDirection: 'row', borderRadius: 14, padding: 4, marginVertical: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  tabText: { fontSize: 14, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  cardTitle: { fontSize: 17, fontWeight: '700', marginBottom: 2 },
  cardSubtitle: { fontSize: 13, marginBottom: 16 },
  pieContainer: { alignItems: 'center', marginBottom: 16 },
  legendGrid: { gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendCat: { flex: 1, fontSize: 13 },
  legendAmt: { fontSize: 13 },
  barLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 12 },
  barLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  emptyChart: { alignItems: 'center', padding: 32, gap: 12 },
  emptyText: { fontSize: 14, textAlign: 'center' },
});
