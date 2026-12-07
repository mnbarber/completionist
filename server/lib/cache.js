const store = new Map();
const TTL = 60 * 60 * 1000;

// Remember the result of loader() for an hour
export async function cached(key, loader) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const data = await loader();
  store.set(key, { at: Date.now(), data });
  return data;
}