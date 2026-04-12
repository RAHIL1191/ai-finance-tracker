const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

async function request(path: string, options: RequestInit = {}, retries = 2): Promise<any> {
  const url = `${BASE_URL}${path}`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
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
