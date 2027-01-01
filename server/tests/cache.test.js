import test from 'node:test';
import assert from 'node:assert/strict';
import { cached, forget, clearCache, setMaxCacheEntries, cacheSize } from '../lib/cache.js';

test.beforeEach(() => {
  clearCache();
  setMaxCacheEntries(2000);
});

test('cached returns loader result and serves subsequent hits without calling loader again', async () => {
  let calls = 0;
  const loader = async () => ({ n: ++calls });

  const first = await cached('k1', loader, 10_000);
  const second = await cached('k1', loader, 10_000);

  assert.deepEqual(first, { n: 1 });
  assert.deepEqual(second, { n: 1 });
  assert.equal(calls, 1);
});

test('cached deduplicates concurrent inflight requests for the same key', async () => {
  let calls = 0;
  const loader = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 20));
    return 'shared';
  };

  const [a, b, c] = await Promise.all([
    cached('inflight', loader),
    cached('inflight', loader),
    cached('inflight', loader),
  ]);

  assert.equal(a, 'shared');
  assert.equal(b, 'shared');
  assert.equal(c, 'shared');
  assert.equal(calls, 1);
});

test('cached does not remember failed loads', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      cached('flaky', async () => {
        calls++;
        throw new Error('boom');
      }),
    /boom/
  );

  const ok = await cached('flaky', async () => {
    calls++;
    return 'recovered';
  });

  assert.equal(ok, 'recovered');
  assert.equal(calls, 2);
});

test('cached expires entries after ttl and supports forget()', async () => {
  let calls = 0;
  await cached('short', async () => ++calls, 15);
  await new Promise((r) => setTimeout(r, 25));
  const afterExpiry = await cached('short', async () => ++calls, 10_000);
  assert.equal(afterExpiry, 2);

  forget('short');
  const afterForget = await cached('short', async () => ++calls, 10_000);
  assert.equal(afterForget, 3);
});

test('cached evicts least-recently-used entries when max size is reached', async () => {
  setMaxCacheEntries(3);

  await cached('a', async () => 'A');
  await cached('b', async () => 'B');
  await cached('c', async () => 'C');
  // Touch 'a' so 'b' becomes the least recently used
  await cached('a', async () => 'A2');
  await cached('d', async () => 'D');

  assert.equal(cacheSize(), 3);

  let bCalls = 0;
  let aCalls = 0;
  await cached('b', async () => `B-${++bCalls}`);
  await cached('a', async () => `A-${++aCalls}`);

  assert.equal(bCalls, 1, 'b should have been evicted');
  assert.equal(aCalls, 0, 'a should have stayed cached because it was refreshed');
});
