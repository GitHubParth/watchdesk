import { API_BASE_URL } from '../config/env.js';

/**
 * Thin HTTP client returning parsed JSON with consistent error extraction.
 */
export async function apiGet(path, { params = {}, signal } = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null && String(value).trim() !== '') {
      query.set(key, String(value));
    }
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await fetch(`${API_BASE_URL}${path}${suffix}`, {
    method: 'GET',
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = body.detail || body.error || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return response.json();
}
