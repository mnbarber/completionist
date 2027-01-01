const store = new Map();
const inflight = new Map();
export const HOUR = 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 2000;

let maxEntries = DEFAULT_MAX_ENTRIES;

function pruneExpired(now) {
  for (const [key, entry] of store) {
    if (now >= entry.expiresAt) store.delete(key);
  }
}

function setEntry(key, data, ttl) {
  const now = Date.now();
  if (store.has(key)) store.delete(key);
  if (store.size >= maxEntries) pruneExpired(now);
  while (store.size >= maxEntries) {
    // Map iterates in insertion order, so the first key is the least recently used
    const oldest = store.keys().next().value;
    store.delete(oldest);
  }
  store.set(key, { expiresAt: now + ttl, data });
}

// Remember the result of loader() for a while (an hour unless told otherwise). Callers that ask
// while it's still loading share that one load. Failures aren't remembered.
export async function cached(key, loader, ttl = HOUR) {
  const hit = store.get(key);
  if (hit) {
    if (Date.now() < hit.expiresAt) {
      // Refresh recency so frequently read keys stay cached
      store.delete(key);
      store.set(key, hit);
      return hit.data;
    }
    store.delete(key);
  }
  if (inflight.has(key)) return inflight.get(key);

  const load = (async () => loader())()
    .then((data) => {
      setEntry(key, data, ttl);
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, load);
  return load;
}

// Drop a remembered result, so the next call loads it fresh
export function forget(key) {
  store.delete(key);
}

// Helpers for tests and diagnostics
export function clearCache() {
  store.clear();
  inflight.clear();
}

export function setMaxCacheEntries(limit) {
  maxEntries = Math.max(1, limit);
}

export function cacheSize() {
  return store.size;
}
