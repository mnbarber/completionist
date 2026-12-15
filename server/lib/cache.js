const store = new Map();
export const HOUR = 60 * 60 * 1000;

// Remember the result of loader() for a while (an hour unless told otherwise)
export async function cached(key, loader, ttl = HOUR) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  const data = await loader();
  store.set(key, { at: Date.now(), data });
  return data;
}
// Drop a remembered result, so the next call loads it fresh
export function forget(key) {
  store.delete(key);
}
