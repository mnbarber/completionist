const store = new Map();
const inflight = new Map();
export const HOUR = 60 * 60 * 1000;

// Remember the result of loader() for a while (an hour unless told otherwise). Callers that ask
// while it's still loading share that one load. Failures aren't remembered.
export async function cached(key, loader, ttl = HOUR) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  if (inflight.has(key)) return inflight.get(key);

  const load = (async () => loader())()
    .then((data) => {
      store.set(key, { at: Date.now(), data });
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
