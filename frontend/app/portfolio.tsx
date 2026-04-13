import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Modal, TextInput, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl, useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PieChart } from 'react-native-gifted-charts';
import { useTheme } from '../context/ThemeContext';
import { apiGet, apiPost, apiDelete } from '../utils/api';
import { formatCAD, formatPercent } from '../utils/formatters';

interface Holding {
  holding_id: string; symbol: string; name: string; quantity: number;
  avg_cost: number; current_price: number; market_value: number;
  gain_loss: number; gain_loss_percent: number; asset_type: string; exchange: string;
}

export default function PortfolioScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [totalValue, setTotalValue] = useState(0);
  const [totalGainLoss, setTotalGainLoss] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ symbol: '', name: '', quantity: '', avg_cost: '', current_price: '', asset_type: 'stock', exchange: '' });

  const fetch = useCallback(async () => {
    try {
      const res = await apiGet('/api/portfolio');
      setHoldings(res.holdings || []);
      setTotalValue(res.total_value || 0);
      setTotalGainLoss(res.total_gain_loss || 0);
    } catch {}
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const handleDelete = async (id: string) => {
    await apiDelete(`/api/portfolio/${id}`);
    fetch();
  };

  const handleSubmit = async () => {
    if (!form.symbol || !form.quantity || !form.avg_cost || !form.current_price) return;
    setSubmitting(true);
    try {
      await apiPost('/api/portfolio', {
        symbol: form.symbol.toUpperCase(), name: form.name || form.symbol,
        quantity: parseFloat(form.quantity), avg_cost: parseFloat(form.avg_cost),
        current_price: parseFloat(form.current_price),
        asset_type: form.asset_type, exchange: form.exchange,
      });
      setShowAdd(false);
      setForm({ symbol: '', name: '', quantity: '', avg_cost: '', current_price: '', asset_type: 'stock', exchange: '' });
      fetch();
    } catch {}
    setSubmitting(false);
  };

  // Pie chart by asset type
  const byType: Record<string, number> = {};
  holdings.forEach(h => { byType[h.asset_type] = (byType[h.asset_type] || 0) + h.market_value; });
  const pieData = Object.entries(byType).map(([type, value], i) => ({
    value, color: colors.chartColors[i % colors.chartColors.length],
    label: type.replace('_', ' ').toUpperCase(),
  }));

  const ASSET_TYPES = ['stock', 'etf', 'mutual_fund', 'crypto', 'bond', 'cash', 'other'];

  if (loading) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['all']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Portfolio</Text>
        <TouchableOpacity testID="add-holding-btn" style={[styles.headerBtn, { backgroundColor: colors.primary }]} onPress={() => setShowAdd(true)}>
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.headerBtnText}>Add Holding</Text>
        </TouchableOpacity>
      </View>

      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetch(); }} tintColor={colors.primary} />} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Portfolio Value Card */}
        <View style={[styles.portfolioCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.portfolioLabel}>Total Portfolio Value</Text>
          <Text style={styles.portfolioValue}>{formatCAD(totalValue)}</Text>
          <View style={[styles.gainBadge, { backgroundColor: totalGainLoss >= 0 ? 'rgba(52,211,153,0.2)' : 'rgba(248,113,113,0.2)' }]}>
            <Ionicons name={totalGainLoss >= 0 ? 'trending-up' : 'trending-down'} size={14} color={totalGainLoss >= 0 ? '#34D399' : '#F87171'} />
            <Text style={[styles.gainText, { color: totalGainLoss >= 0 ? '#34D399' : '#F87171' }]}>
              {totalGainLoss >= 0 ? '+' : ''}{formatCAD(totalGainLoss)} all time
            </Text>
          </View>
        </View>

        {/* Allocation Pie */}
        {pieData.length > 0 && (
          <View testID="portfolio-pie" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Asset Allocation</Text>
            <View style={styles.pieRow}>
              <PieChart
                data={pieData}
                donut
                innerRadius={50}
                radius={70}
                centerLabelComponent={() => (
                  <Text style={[{ fontSize: 10, color: colors.textSecondary, textAlign: 'center' }]}>
                    {holdings.length}{'\n'}Holdings
                  </Text>
                )}
              />
              <View style={styles.pieLegend}>
                {pieData.map((p, i) => (
                  <View key={p.label} style={styles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: p.color }]} />
                    <Text style={[styles.legendLabel, { color: colors.text }]}>{p.label}</Text>
                    <Text style={[styles.legendAmount, { color: colors.textSecondary }]}>{formatCAD(p.value)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* Holdings List */}
        <View testID="holdings-list" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Holdings</Text>
          {holdings.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="pie-chart-outline" size={48} color={colors.border} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>Add your first holding to get started</Text>
            </View>
          ) : (
            holdings.map((h, i) => (
              <View key={h.holding_id} testID={`holding-${h.holding_id}`} style={[styles.holdingRow, i < holdings.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                <View style={styles.holdingLeft}>
                  <View style={[styles.symbolBadge, { backgroundColor: colors.primaryLight }]}>
                    <Text style={[styles.symbolText, { color: colors.primary }]}>{h.symbol.slice(0, 4)}</Text>
                  </View>
                  <View style={styles.holdingInfo}>
                    <Text style={[styles.holdingSymbol, { color: colors.text }]}>{h.symbol}</Text>
                    <Text style={[styles.holdingName, { color: colors.textSecondary }]} numberOfLines={1}>{h.name}</Text>
                    <Text style={[styles.holdingMeta, { color: colors.textTertiary }]}>
                      {h.quantity} × {formatCAD(h.current_price)}
                    </Text>
                  </View>
                </View>
                <View style={styles.holdingRight}>
                  <Text style={[styles.holdingValue, { color: colors.text }]}>{formatCAD(h.market_value)}</Text>
                  <View style={[styles.gainPill, { backgroundColor: h.gain_loss >= 0 ? colors.successLight : colors.dangerLight }]}>
                    <Text style={[styles.gainPillText, { color: h.gain_loss >= 0 ? colors.success : colors.danger }]}>
                      {formatPercent(h.gain_loss_percent)}
                    </Text>
                  </View>
                  <TouchableOpacity testID={`delete-holding-${h.holding_id}`} onPress={() => handleDelete(h.holding_id)} style={{ padding: 4 }}>
                    <Ionicons name="trash-outline" size={16} color={colors.textTertiary} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Add Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Holding</Text>
              <TouchableOpacity onPress={() => setShowAdd(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[
                { key: 'symbol', label: 'Symbol (e.g. XEQT.TO)', placeholder: 'XEQT.TO', keyboard: 'default' },
                { key: 'name', label: 'Name', placeholder: 'iShares Core Equity ETF', keyboard: 'default' },
                { key: 'quantity', label: 'Quantity', placeholder: '100', keyboard: 'decimal-pad' },
                { key: 'avg_cost', label: 'Avg Cost (CAD)', placeholder: '29.50', keyboard: 'decimal-pad' },
                { key: 'current_price', label: 'Current Price (CAD)', placeholder: '32.80', keyboard: 'decimal-pad' },
                { key: 'exchange', label: 'Exchange (optional)', placeholder: 'TSX', keyboard: 'default' },
              ].map(f => (
                <View key={f.key}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{f.label}</Text>
                  <TextInput
                    testID={`holding-${f.key}`}
                    style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
                    placeholder={f.placeholder}
                    placeholderTextColor={colors.textTertiary}
                    keyboardType={f.keyboard as any}
                    value={form[f.key as keyof typeof form]}
                    onChangeText={v => setForm(prev => ({ ...prev, [f.key]: v }))}
                  />
                </View>
              ))}
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Asset Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {ASSET_TYPES.map(t => (
                  <TouchableOpacity key={t} style={[styles.typeChip, { backgroundColor: form.asset_type === t ? colors.primary : colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => setForm(f => ({ ...f, asset_type: t }))}>
                    <Text style={[styles.typeChipText, { color: form.asset_type === t ? '#fff' : colors.text }]}>{t.replace('_', ' ')}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity testID="submit-holding" style={[styles.submitBtn, { backgroundColor: colors.primary }]} onPress={handleSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Add Holding</Text>}
              </TouchableOpacity>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  headerTitle: { fontSize: 20, fontWeight: '700' },
  headerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  headerBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  scroll: { padding: 16, gap: 12 },
  portfolioCard: { borderRadius: 20, padding: 24, gap: 8 },
  portfolioLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  portfolioValue: { color: '#fff', fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  gainBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  gainText: { fontSize: 13, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  cardTitle: { fontSize: 17, fontWeight: '700', marginBottom: 12 },
  pieRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  pieLegend: { flex: 1, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 12 },
  legendAmount: { fontSize: 12 },
  holdingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, gap: 8 },
  holdingLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
  symbolBadge: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  symbolText: { fontSize: 12, fontWeight: '700' },
  holdingInfo: { flex: 1 },
  holdingSymbol: { fontSize: 15, fontWeight: '700' },
  holdingName: { fontSize: 12 },
  holdingMeta: { fontSize: 11, marginTop: 2 },
  holdingRight: { alignItems: 'flex-end', gap: 4 },
  holdingValue: { fontSize: 15, fontWeight: '600' },
  gainPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  gainPillText: { fontSize: 11, fontWeight: '700' },
  emptyState: { alignItems: 'center', padding: 32, gap: 8 },
  emptyText: { fontSize: 14, textAlign: 'center' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 10 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  typeChip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8 },
  typeChipText: { fontSize: 13, fontWeight: '500' },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 16 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
