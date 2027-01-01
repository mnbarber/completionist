import { fetchJson } from './http.js';

const BASE = 'https://api.rawg.io/api';

// Shared RAWG client so every caller gets the same key handling, timeout, and error shape.
export function rawgGet(path, params = {}, { timeout = 15_000 } = {}) {
  const url = new URL(`${BASE}${path}`);
  url.searchParams.set('key', process.env.RAWG_KEY ?? '');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return fetchJson(url, { timeout, label: 'RAWG' });
}
