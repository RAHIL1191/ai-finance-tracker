import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost, setSessionToken, getSessionToken } from '../utils/api';

interface User {
  user_id: string;
  email: string;
  name: string;
  picture: string;
  currency: string;
  locale: string;
  theme: string;
  ai_model: string;
  notifications: {
    email: boolean;
    bill_reminders: boolean;
    weekly_report: boolean;
    anomaly_alerts: boolean;
  };
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  checkAuth: () => Promise<void>;
  login: (sessionId: string) => Promise<boolean>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null, loading: true, isAuthenticated: false,
  checkAuth: async () => {}, login: async () => false,
  logout: async () => {}, updateUser: () => {},
});

interface AuthProviderProps {
  children: React.ReactNode;
  pendingSessionId?: string | null;
}

export function AuthProvider({ children, pendingSessionId }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const token = await getSessionToken();
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }
      const data = await apiGet('/api/auth/me');
      setUser(data);
    } catch {
      setUser(null);
      await setSessionToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // If there's a pending session_id from OAuth redirect, skip checkAuth.
    // AuthCallbackHandler in _layout.tsx will call login() with the session_id.
    if (pendingSessionId) {
      setLoading(false);
      return;
    }
    checkAuth();
  }, [checkAuth, pendingSessionId]);

  const login = async (sessionId: string): Promise<boolean> => {
    try {
      const data = await apiPost('/api/auth/session', { session_id: sessionId });
      if (data.user && data.session_token) {
        await setSessionToken(data.session_token);
        setUser(data.user);
        return true;
      }
      return false;
    } catch (e) {
      console.error('Login error:', e);
      return false;
    }
  };

  const logout = async () => {
    try {
      await apiPost('/api/auth/logout', {});
    } catch {}
    await setSessionToken(null);
    setUser(null);
  };

  const updateUser = (updates: Partial<User>) => {
    if (user) setUser({ ...user, ...updates });
  };

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthenticated: !!user,
      checkAuth, login, logout, updateUser
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
