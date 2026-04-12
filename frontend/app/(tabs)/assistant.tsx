import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, KeyboardAvoidingView, Platform, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { apiGet, apiPost, apiDelete } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

interface Message { role: string; content: string; timestamp?: string; }

export default function AssistantScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const scrollRef = useRef<ScrollView>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiGet('/api/ai/chat/history');
      setMessages(res.messages || []);
    } catch {}
    setHistoryLoading(false);
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    const userMsg: Message = { role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await apiPost('/api/ai/chat', { message: text });
      const assistantMsg: Message = { role: 'assistant', content: res.response };
      setMessages(prev => [...prev, assistantMsg]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' }]);
    }
    setLoading(false);
  };

  const clearHistory = async () => {
    await apiDelete('/api/ai/chat/history');
    setMessages([]);
  };

  const QUICK_PROMPTS = [
    "How is my spending this month?",
    "Where can I save money?",
    "Analyze my top expenses",
    "Tips to build emergency fund",
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      {/* Header info */}
      <View style={[styles.contextBanner, { backgroundColor: colors.primaryLight, borderBottomColor: colors.border }]}>
        <Ionicons name="information-circle" size={16} color={colors.primary} />
        <Text style={[styles.contextText, { color: colors.primary }]}>
          FinSight AI has context of your last 30 transactions
        </Text>
        {messages.length > 0 && (
          <TouchableOpacity testID="clear-chat-btn" onPress={clearHistory} style={styles.clearBtn}>
            <Text style={[styles.clearText, { color: colors.primary }]}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={100}>
        {historyLoading ? (
          <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.messageList}
            contentContainerStyle={styles.messageContent}
            showsVerticalScrollIndicator={false}
          >
            {messages.length === 0 ? (
              <View style={styles.welcomeContainer}>
                <View style={[styles.aiAvatar, { backgroundColor: colors.primary }]}>
                  <Ionicons name="sparkles" size={28} color="#fff" />
                </View>
                <Text style={[styles.welcomeTitle, { color: colors.text }]}>FinSight AI</Text>
                <Text style={[styles.welcomeSubtitle, { color: colors.textSecondary }]}>
                  Your intelligent Canadian finance assistant. Ask me anything about your spending, savings, investments, or TFSA/RRSP strategies.
                </Text>
                <View style={styles.quickPromptsGrid}>
                  {QUICK_PROMPTS.map(p => (
                    <TouchableOpacity
                      key={p}
                      testID={`quick-prompt-${p.slice(0, 20)}`}
                      style={[styles.quickPrompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      onPress={() => { setInput(p); }}
                    >
                      <Text style={[styles.quickPromptText, { color: colors.text }]}>{p}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              messages.map((msg, i) => (
                <View key={i} style={[styles.messageRow, msg.role === 'user' && styles.userMessageRow]}>
                  {msg.role === 'assistant' && (
                    <View style={[styles.msgAvatar, { backgroundColor: colors.primary }]}>
                      <Ionicons name="sparkles" size={14} color="#fff" />
                    </View>
                  )}
                  <View style={[
                    styles.messageBubble,
                    msg.role === 'user'
                      ? { backgroundColor: colors.primary }
                      : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }
                  ]}>
                    <Text style={[styles.messageText, { color: msg.role === 'user' ? '#fff' : colors.text }]}>
                      {msg.content}
                    </Text>
                  </View>
                </View>
              ))
            )}
            {loading && (
              <View style={styles.messageRow}>
                <View style={[styles.msgAvatar, { backgroundColor: colors.primary }]}>
                  <Ionicons name="sparkles" size={14} color="#fff" />
                </View>
                <View style={[styles.messageBubble, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
                  <View style={styles.typingIndicator}>
                    {[0, 1, 2].map(i => (
                      <View key={i} style={[styles.typingDot, { backgroundColor: colors.textTertiary }]} />
                    ))}
                  </View>
                </View>
              </View>
            )}
            <View style={{ height: 16 }} />
          </ScrollView>
        )}

        {/* Input Bar */}
        <View style={[styles.inputBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <TextInput
            testID="chat-input"
            style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
            placeholder="Ask about your finances..."
            placeholderTextColor={colors.textTertiary}
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={500}
            returnKeyType="send"
          />
          <TouchableOpacity
            testID="send-message-btn"
            style={[styles.sendBtn, { backgroundColor: input.trim() && !loading ? colors.primary : colors.border }]}
            onPress={sendMessage}
            disabled={!input.trim() || loading}
          >
            {loading ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="send" size={18} color="#fff" />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contextBanner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 8, borderBottomWidth: 1 },
  contextText: { flex: 1, fontSize: 12, fontWeight: '500' },
  clearBtn: {},
  clearText: { fontSize: 12, fontWeight: '600' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  messageList: { flex: 1 },
  messageContent: { padding: 16, gap: 12 },
  welcomeContainer: { alignItems: 'center', paddingTop: 32, paddingHorizontal: 16, gap: 12 },
  aiAvatar: { width: 72, height: 72, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  welcomeTitle: { fontSize: 22, fontWeight: '700' },
  welcomeSubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 22 },
  quickPromptsGrid: { width: '100%', gap: 8, marginTop: 16 },
  quickPrompt: { borderRadius: 12, borderWidth: 1, padding: 14 },
  quickPromptText: { fontSize: 14, fontWeight: '500' },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  userMessageRow: { flexDirection: 'row-reverse' },
  msgAvatar: { width: 28, height: 28, borderRadius: 10, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  messageBubble: { maxWidth: '80%', borderRadius: 16, padding: 12 },
  messageText: { fontSize: 15, lineHeight: 22 },
  typingIndicator: { flexDirection: 'row', gap: 4, padding: 4 },
  typingDot: { width: 8, height: 8, borderRadius: 4 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', padding: 12, gap: 10, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 12, fontSize: 15, maxHeight: 120, minHeight: 48 },
  sendBtn: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
});
