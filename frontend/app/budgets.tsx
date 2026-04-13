import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Modal, TextInput, KeyboardAvoidingView, Platform,
  ActivityIndicator, RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { apiGet, apiPost, apiPatch, apiDelete } from '../utils/api';
import { formatCAD, CATEGORIES } from '../utils/formatters';

interface Budget {
  budget_id: string; category: string; monthly_limit: number;
  current_spend: number; currency: string;
}
interface Goal {
  goal_id: string; name: string; target_amount: number; current_amount: number;
  monthly_contribution: number; category: string; status: string;
  ai_projection: { months_to_goal: number; projected_date: string; advice: string; };
}

function ProgressBar({ value, max, color, bg }: { value: number; max: number; color: string; bg: string }) {
  const pct = Math.min(100, max > 0 ? (value / max) * 100 : 0);
  return (
    <View style={[styles.progressTrack, { backgroundColor: bg }]}>
      <View style={[styles.progressFill, { width: `${pct}%` as any, backgroundColor: color }]} />
    </View>
  );
}

export default function BudgetsScreen() {
  const { colors } = useTheme();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddBudget, setShowAddBudget] = useState(false);
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [budgetForm, setBudgetForm] = useState({ category: '', monthly_limit: '' });
  const [goalForm, setGoalForm] = useState({ name: '', target_amount: '', current_amount: '', monthly_contribution: '', category: 'Savings' });

  const fetch = useCallback(async () => {
    try {
      const [bRes, gRes] = await Promise.all([apiGet('/api/budgets'), apiGet('/api/goals')]);
      setBudgets(bRes.budgets || []);
      setGoals(gRes.goals || []);
    } catch {}
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const handleAddBudget = async () => {
    if (!budgetForm.category || !budgetForm.monthly_limit) return;
    setSubmitting(true);
    try {
      await apiPost('/api/budgets', { category: budgetForm.category, monthly_limit: parseFloat(budgetForm.monthly_limit) });
      setShowAddBudget(false);
      setBudgetForm({ category: '', monthly_limit: '' });
      fetch();
    } catch {}
    setSubmitting(false);
  };

  const handleDeleteBudget = async (id: string) => {
    await apiDelete(`/api/budgets/${id}`);
    fetch();
  };

  const handleAddGoal = async () => {
    if (!goalForm.name || !goalForm.target_amount || !goalForm.monthly_contribution) return;
    setSubmitting(true);
    try {
      await apiPost('/api/goals', {
        name: goalForm.name,
        target_amount: parseFloat(goalForm.target_amount),
        current_amount: parseFloat(goalForm.current_amount) || 0,
        monthly_contribution: parseFloat(goalForm.monthly_contribution),
        category: goalForm.category,
      });
      setShowAddGoal(false);
      setGoalForm({ name: '', target_amount: '', current_amount: '', monthly_contribution: '', category: 'Savings' });
      fetch();
    } catch {}
    setSubmitting(false);
  };

  const handleDeleteGoal = async (id: string) => {
    await apiDelete(`/api/goals/${id}`);
    fetch();
  };

  if (loading) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;

  const totalBudgetLimit = budgets.reduce((s, b) => s + b.monthly_limit, 0);
  const totalBudgetSpend = budgets.reduce((s, b) => s + b.current_spend, 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['all']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Budgets & Goals</Text>
      </View>

      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetch(); }} tintColor={colors.primary} />} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Budget Summary */}
        <View style={[styles.summaryCard, { backgroundColor: colors.primary }]}>
          <View>
            <Text style={styles.summaryLabel}>Monthly Budget Used</Text>
            <Text style={styles.summaryValue}>{formatCAD(totalBudgetSpend)}</Text>
            <Text style={styles.summarySubtitle}>of {formatCAD(totalBudgetLimit)} total</Text>
          </View>
          <View style={styles.summaryCircle}>
            <Text style={styles.summaryPct}>{totalBudgetLimit > 0 ? Math.round(totalBudgetSpend / totalBudgetLimit * 100) : 0}%</Text>
          </View>
        </View>

        {/* Budgets Section */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Monthly Budgets</Text>
          <TouchableOpacity testID="add-budget-btn" style={[styles.addBtn, { backgroundColor: colors.primaryLight }]} onPress={() => setShowAddBudget(true)}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={[styles.addBtnText, { color: colors.primary }]}>Add Budget</Text>
          </TouchableOpacity>
        </View>

        {budgets.length === 0 ? (
          <View testID="empty-budgets" style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="wallet-outline" size={40} color={colors.border} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No budgets yet</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Set spending limits by category</Text>
          </View>
        ) : (
          budgets.map(b => {
            const pct = b.monthly_limit > 0 ? (b.current_spend / b.monthly_limit) * 100 : 0;
            const isOver = pct >= 100;
            const isWarning = pct >= 80 && !isOver;
            const barColor = isOver ? colors.danger : isWarning ? colors.warning : colors.success;
            return (
              <View testID={`budget-${b.budget_id}`} key={b.budget_id} style={[styles.budgetCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.budgetHeader}>
                  <Text style={[styles.budgetCategory, { color: colors.text }]}>{b.category}</Text>
                  <View style={styles.budgetRight}>
                    {isOver && <View style={[styles.overBadge, { backgroundColor: colors.dangerLight }]}><Text style={[styles.overText, { color: colors.danger }]}>Over Budget</Text></View>}
                    <TouchableOpacity testID={`delete-budget-${b.budget_id}`} onPress={() => handleDeleteBudget(b.budget_id)}>
                      <Ionicons name="trash-outline" size={16} color={colors.textTertiary} />
                    </TouchableOpacity>
                  </View>
                </View>
                <ProgressBar value={b.current_spend} max={b.monthly_limit} color={barColor} bg={colors.surfaceSecondary} />
                <View style={styles.budgetFooter}>
                  <Text style={[styles.budgetSpend, { color: barColor }]}>{formatCAD(b.current_spend)}</Text>
                  <Text style={[styles.budgetLimit, { color: colors.textSecondary }]}>of {formatCAD(b.monthly_limit)}</Text>
                  <Text style={[styles.budgetPct, { color: barColor }]}>{Math.round(pct)}%</Text>
                </View>
              </View>
            );
          })
        )}

        {/* Goals Section */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Savings Goals</Text>
          <TouchableOpacity testID="add-goal-btn" style={[styles.addBtn, { backgroundColor: colors.primaryLight }]} onPress={() => setShowAddGoal(true)}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={[styles.addBtnText, { color: colors.primary }]}>Add Goal</Text>
          </TouchableOpacity>
        </View>

        {goals.length === 0 ? (
          <View testID="empty-goals" style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="trophy-outline" size={40} color={colors.border} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No goals yet</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Set a savings goal and let AI project your completion date</Text>
          </View>
        ) : (
          goals.map(g => {
            const pct = g.target_amount > 0 ? (g.current_amount / g.target_amount) * 100 : 0;
            const proj = g.ai_projection;
            return (
              <View testID={`goal-${g.goal_id}`} key={g.goal_id} style={[styles.goalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.goalHeader}>
                  <View>
                    <Text style={[styles.goalName, { color: colors.text }]}>{g.name}</Text>
                    <Text style={[styles.goalCategory, { color: colors.textSecondary }]}>{g.category}</Text>
                  </View>
                  <View style={styles.goalHeaderRight}>
                    <View style={[styles.projBadge, { backgroundColor: colors.primaryLight }]}>
                      <Ionicons name="sparkles" size={12} color={colors.primary} />
                      <Text style={[styles.projText, { color: colors.primary }]}>{proj?.projected_date?.slice(0, 7) || 'N/A'}</Text>
                    </View>
                    <TouchableOpacity testID={`delete-goal-${g.goal_id}`} onPress={() => handleDeleteGoal(g.goal_id)}>
                      <Ionicons name="trash-outline" size={16} color={colors.textTertiary} />
                    </TouchableOpacity>
                  </View>
                </View>
                <ProgressBar value={g.current_amount} max={g.target_amount} color={colors.primary} bg={colors.surfaceSecondary} />
                <View style={styles.goalFooter}>
                  <Text style={[styles.goalProgress, { color: colors.primary }]}>{formatCAD(g.current_amount)}</Text>
                  <Text style={[styles.goalTarget, { color: colors.textSecondary }]}>of {formatCAD(g.target_amount)}</Text>
                  <Text style={[styles.goalPct, { color: colors.primary }]}>{Math.round(pct)}%</Text>
                </View>
                {proj?.advice && (
                  <View style={[styles.aiAdvice, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="bulb" size={13} color={colors.primary} />
                    <Text style={[styles.aiAdviceText, { color: colors.primary }]}>{proj.advice}</Text>
                  </View>
                )}
                <Text style={[styles.goalContrib, { color: colors.textSecondary }]}>
                  Contributing {formatCAD(g.monthly_contribution)}/mo · {proj?.months_to_goal || 0} months to go
                </Text>
              </View>
            );
          })
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Add Budget Modal */}
      <Modal visible={showAddBudget} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Budget</Text>
              <TouchableOpacity onPress={() => setShowAddBudget(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
            <ScrollView style={{ maxHeight: 180 }}>
              {CATEGORIES.filter(c => !['Income', 'Transfers'].includes(c)).map(cat => (
                <TouchableOpacity key={cat} style={[styles.catOption, { borderBottomColor: colors.border }]} onPress={() => setBudgetForm(f => ({ ...f, category: cat }))}>
                  <Text style={[styles.catOptionText, { color: budgetForm.category === cat ? colors.primary : colors.text }]}>{cat}</Text>
                  {budgetForm.category === cat && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Monthly Limit (CAD)</Text>
            <TextInput testID="budget-limit" style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder="500.00" placeholderTextColor={colors.textTertiary} keyboardType="decimal-pad" value={budgetForm.monthly_limit} onChangeText={v => setBudgetForm(f => ({ ...f, monthly_limit: v }))} />
            <TouchableOpacity testID="submit-budget" style={[styles.submitBtn, { backgroundColor: colors.primary }]} onPress={handleAddBudget} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Create Budget</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Goal Modal */}
      <Modal visible={showAddGoal} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Savings Goal</Text>
              <TouchableOpacity onPress={() => setShowAddGoal(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[
                { key: 'name', label: 'Goal Name', placeholder: 'Emergency Fund', keyboard: 'default' },
                { key: 'target_amount', label: 'Target Amount (CAD)', placeholder: '20000', keyboard: 'decimal-pad' },
                { key: 'current_amount', label: 'Current Amount (CAD)', placeholder: '0', keyboard: 'decimal-pad' },
                { key: 'monthly_contribution', label: 'Monthly Contribution (CAD)', placeholder: '500', keyboard: 'decimal-pad' },
              ].map(f => (
                <View key={f.key}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{f.label}</Text>
                  <TextInput testID={`goal-${f.key}`} style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]} placeholder={f.placeholder} placeholderTextColor={colors.textTertiary} keyboardType={f.keyboard as any} value={goalForm[f.key as keyof typeof goalForm]} onChangeText={v => setGoalForm(prev => ({ ...prev, [f.key]: v }))} />
                </View>
              ))}
              <View style={[styles.aiNote, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="sparkles" size={14} color={colors.primary} />
                <Text style={[styles.aiNoteText, { color: colors.primary }]}>AI will calculate your projected completion date and give personalized advice</Text>
              </View>
              <TouchableOpacity testID="submit-goal" style={[styles.submitBtn, { backgroundColor: colors.primary }]} onPress={handleAddGoal} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Create Goal with AI Forecast</Text>}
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
  header: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  headerTitle: { fontSize: 20, fontWeight: '700' },
  scroll: { padding: 16, gap: 12 },
  summaryCard: { borderRadius: 20, padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginBottom: 4 },
  summaryValue: { color: '#fff', fontSize: 28, fontWeight: '700' },
  summarySubtitle: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 4 },
  summaryCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  summaryPct: { color: '#fff', fontSize: 18, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  addBtnText: { fontSize: 13, fontWeight: '600' },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '600' },
  emptySubtitle: { fontSize: 13, textAlign: 'center' },
  budgetCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  budgetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetCategory: { fontSize: 15, fontWeight: '600' },
  budgetRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  overText: { fontSize: 11, fontWeight: '600' },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  budgetFooter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  budgetSpend: { fontSize: 14, fontWeight: '700' },
  budgetLimit: { fontSize: 13, flex: 1 },
  budgetPct: { fontSize: 13, fontWeight: '600' },
  goalCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  goalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  goalName: { fontSize: 15, fontWeight: '600' },
  goalCategory: { fontSize: 12, marginTop: 2 },
  goalHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  projBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  projText: { fontSize: 11, fontWeight: '600' },
  goalFooter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  goalProgress: { fontSize: 14, fontWeight: '700' },
  goalTarget: { fontSize: 13, flex: 1 },
  goalPct: { fontSize: 13, fontWeight: '600' },
  aiAdvice: { flexDirection: 'row', gap: 6, borderRadius: 10, padding: 10, alignItems: 'flex-start' },
  aiAdviceText: { fontSize: 12, flex: 1, lineHeight: 17 },
  goalContrib: { fontSize: 12 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, marginBottom: 6, marginTop: 10 },
  input: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15 },
  catOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  catOptionText: { fontSize: 15 },
  aiNote: { flexDirection: 'row', gap: 8, borderRadius: 12, padding: 12, marginTop: 12 },
  aiNoteText: { fontSize: 13, flex: 1 },
  submitBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 16 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
