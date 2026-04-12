import { Tabs, useRouter } from 'expo-router';
import { TouchableOpacity, View, Text, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function TabBarIcon({ name, focused, color }: { name: any; focused: boolean; color: string }) {
  return <Ionicons name={name} size={24} color={color} />;
}

function HeaderRight() {
  const { colors, toggleTheme, isDark } = useTheme();
  const { user, logout } = useAuth();
  const router = useRouter();

  return (
    <View style={styles.headerRight}>
      <TouchableOpacity
        testID="theme-toggle-btn"
        onPress={toggleTheme}
        style={[styles.headerBtn, { backgroundColor: colors.surfaceSecondary }]}
      >
        <Ionicons name={isDark ? 'sunny' : 'moon'} size={18} color={colors.textSecondary} />
      </TouchableOpacity>
      <TouchableOpacity
        testID="settings-btn"
        onPress={() => router.push('/settings')}
        style={[styles.headerBtn, { backgroundColor: colors.surfaceSecondary }]}
      >
        {user?.picture ? (
          <Image source={{ uri: user.picture }} style={styles.avatar} />
        ) : (
          <Ionicons name="person" size={18} color={colors.textSecondary} />
        )}
      </TouchableOpacity>
    </View>
  );
}

function HeaderLeft({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.headerLeft}>
      <View style={[styles.logoSmall, { backgroundColor: colors.primary }]}>
        <Ionicons name="trending-up" size={14} color="#fff" />
      </View>
      <Text style={[styles.headerTitle, { color: colors.text }]}>{title}</Text>
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const tabBarStyle = {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    height: 60 + insets.bottom,
    paddingBottom: insets.bottom,
    elevation: 0,
    shadowOpacity: 0,
  };

  const screenOptions = {
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textTertiary,
    tabBarStyle,
    tabBarLabelStyle: { fontSize: 11, fontWeight: '500' as const, marginTop: -2 },
    headerStyle: { backgroundColor: colors.surface, shadowOpacity: 0, elevation: 0 },
    headerTintColor: colors.text,
    headerShadowVisible: false,
    headerRight: () => <HeaderRight />,
  };

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ focused, color }) => <TabBarIcon name={focused ? 'home' : 'home-outline'} focused={focused} color={color} />,
          headerLeft: () => <HeaderLeft title="FinSight" />,
          headerTitle: '',
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          tabBarIcon: ({ focused, color }) => <TabBarIcon name={focused ? 'swap-horizontal' : 'swap-horizontal-outline'} focused={focused} color={color} />,
          headerTitle: 'Transactions',
        }}
      />
      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Accounts',
          tabBarIcon: ({ focused, color }) => <TabBarIcon name={focused ? 'wallet' : 'wallet-outline'} focused={focused} color={color} />,
          headerTitle: 'Accounts',
        }}
      />
      <Tabs.Screen
        name="bills"
        options={{
          title: 'Bills',
          tabBarIcon: ({ focused, color }) => <TabBarIcon name={focused ? 'calendar' : 'calendar-outline'} focused={focused} color={color} />,
          headerTitle: 'Bills',
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: 'Analytics',
          tabBarIcon: ({ focused, color }) => <TabBarIcon name={focused ? 'bar-chart' : 'bar-chart-outline'} focused={focused} color={color} />,
          headerTitle: 'Analytics',
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: 'AI Assistant',
          tabBarIcon: ({ focused, color }) => <TabBarIcon name={focused ? 'chatbubble' : 'chatbubble-outline'} focused={focused} color={color} />,
          headerTitle: 'AI Assistant',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 16 },
  headerBtn: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  avatar: { width: 28, height: 28, borderRadius: 14 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 16 },
  logoSmall: { width: 28, height: 28, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
});
