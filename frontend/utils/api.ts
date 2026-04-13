import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';
const SESSION_KEY = '@finsight_session_token';

export async function setSessionToken(token: string | null): Promise<void> {
  try {
    if (token) {
      await AsyncStorage.setItem(SESSION_KEY, token);
    } else {
      await AsyncStorage.removeItem(SESSION_KEY);
    }
  } catch {}
}

export async function getSessionToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

async function request(path: string, options: RequestInit = {}, retries = 2): Promise<any> {
  const url = `${BASE_URL}${path}`;
  const token = await getSessionToken();
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          ...options.headers,
        },
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: 'Network error' }));
        throw new Error(error.detail || `HTTP ${response.status}`);
      }
      return response.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

export const apiGet = (path: string) => request(path);
export const apiPost = (path: string, body: any) => request(path, { method: 'POST', body: JSON.stringify(body) });
export const apiPatch = (path: string, body: any) => request(path, { method: 'PATCH', body: JSON.stringify(body) });
export const apiDelete = (path: string) => request(path, { method: 'DELETE' });
