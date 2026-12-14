import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { decrypt, encrypt } from '../lib/crypto.js';
import { cleanToken, hcQuery } from '../lib/hardcover.js';
import { syncBatch, whoAmI } from '../lib/hardcoverSync.js';
import HardcoverConnection from '../models/HardcoverConnection.js';
import HardcoverBook from '../models/HardcoverBook.js';

const router = Router();
router.use(requireAuth);

const EXPIRED = 'Hardcover no longer accepts your API key. They expire once a year, so please paste a new one.';

// If Hardcover rejects the key, forget it so the page asks for a new one
async function handleError(conn, err, res) {
  if (err.scope) return res.status(409).json({ error: NO_SCOPE, reconnect: true });
  if (err.status === 401) {
    conn.token = undefined;
    conn.run = undefined;
    await conn.save();
    return res.status(409).json({ error: EXPIRED, reconnect: true });
  }
  console.error('Hardcover request failed:', err.message);
  return res.status(502).json({ error: 'Could not reach Hardcover right now. Please try again.' });
}

const NO_SCOPE =
  "That key works, but Hardcover says it isn't allowed to read your library. Use the personal API key from hardcover.app/account/api.";

// Make sure the key can read your shelves, not just who you are
async function checkLibraryAccess(token) {
  await hcQuery('{ me { user_books(limit: 1) { id } } }', {}, token);
}

// GET /api/hardcover: connection status. The key itself is never sent back.
router.get('/', async (req, res) => {
  const c = await HardcoverConnection.findOne({ userId: req.uid });
  const unmatched = c ? await HardcoverBook.find({ userId: req.uid, outcome: 'unmatched' }).select('title') : [];
  res.json({
    connected: Boolean(c?.token),
    username: c?.username ?? null,
    lastSyncAt: c?.lastSyncAt ?? null,
    autoSync: c?.autoSync ?? true,
    unmatched: unmatched.map((b) => b.title),
  });
});

// PUT /api/hardcover/token with { token }: check the key with Hardcover, then keep it (encrypted)
router.put('/token', async (req, res) => {
  const token = cleanToken(req.body.token);
  // Hardcover keys are long JWTs; anything short is a copy-and-paste slip
  if (token.length < 40 || token.length > 4000 || /\s/.test(token)) {
    return res.status(400).json({ error: "That doesn't look like a Hardcover API key. Copy the whole thing from hardcover.app/account/api." });
  }

  let me;
  try {
    me = await whoAmI(token);
    await checkLibraryAccess(token);
  } catch (err) {
    if (err.scope) return res.status(400).json({ error: NO_SCOPE });
    if (err.status === 401) {
      return res.status(400).json({ error: "Hardcover didn't accept that key. Check you copied all of it." });
    }
    console.error('Hardcover key check failed:', err.message);
    return res.status(502).json({ error: 'Could not reach Hardcover right now. Please try again.' });
  }

  // A different Hardcover account means starting over, so its books are all looked at
  const existing = await HardcoverConnection.findOne({ userId: req.uid });
  if (existing?.hardcoverUserId && existing.hardcoverUserId !== me.id) {
    await HardcoverBook.deleteMany({ userId: req.uid });
    existing.syncedThrough = undefined;
    existing.run = undefined;
  }

  const conn = existing ?? new HardcoverConnection({ userId: req.uid });
  conn.token = encrypt(token);
  conn.hardcoverUserId = me.id;
  conn.username = me.username;
  await conn.save();
  res.json({ connected: true, username: me.username });
});

// PATCH /api/hardcover with { autoSync }
router.patch('/', async (req, res) => {
  if (typeof req.body.autoSync !== 'boolean') {
    return res.status(400).json({ error: 'autoSync must be true or false.' });
  }
  const conn = await HardcoverConnection.findOneAndUpdate(
    { userId: req.uid },
    { $set: { autoSync: req.body.autoSync } },
    { new: true }
  );
  if (!conn) return res.status(400).json({ error: 'Connect Hardcover first.' });
  res.json({ autoSync: conn.autoSync });
});

// DELETE /api/hardcover: forget the key and the sync record. Books already synced stay.
router.delete('/', async (req, res) => {
  await Promise.all([
    HardcoverConnection.deleteOne({ userId: req.uid }),
    HardcoverBook.deleteMany({ userId: req.uid }),
  ]);
  res.status(204).end();
});

// POST /api/hardcover/sync with { offset }: one page. The browser keeps calling until done.
router.post('/sync', async (req, res) => {
  const conn = await HardcoverConnection.findOne({ userId: req.uid });
  if (!conn?.token) return res.status(400).json({ error: 'Connect Hardcover first.' });

  const offset = Number(req.body.offset ?? 0);
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000) {
    return res.status(400).json({ error: 'Bad place to continue from.' });
  }

  try {
    res.json(await syncBatch({ uid: req.uid, conn, token: decrypt(conn.token), offset }));
  } catch (err) {
    handleError(conn, err, res);
  }
});

// POST /api/hardcover/retry-unmatched: look at books we couldn't find again, next sync
router.post('/retry-unmatched', async (req, res) => {
  const conn = await HardcoverConnection.findOne({ userId: req.uid });
  if (!conn) return res.status(400).json({ error: 'Connect Hardcover first.' });

  const { deletedCount } = await HardcoverBook.deleteMany({ userId: req.uid, outcome: 'unmatched' });
  // Start from the beginning; books already handled are skipped quickly
  conn.syncedThrough = undefined;
  conn.run = undefined;
  await conn.save();
  res.json({ cleared: deletedCount });
});

export default router;
