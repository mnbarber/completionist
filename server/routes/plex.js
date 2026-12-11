import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import PlexConnection from '../models/PlexConnection.js';
import { requireAuth } from '../middleware/auth.js';
import { decrypt, encrypt } from '../lib/crypto.js';
import { authUrl, checkPin, createPin, listServers, openServer } from '../lib/plex.js';
import { syncBatch } from '../lib/plexSync.js';
import PlexPlay from '../models/PlexPlay.js';

const router = Router();
router.use(requireAuth);

function validZone(zone) {
  if (typeof zone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// If Plex says the sign-in is no longer valid, forget the token so the page asks to reconnect
async function handlePlexError(conn, err, res) {
  if (err.status === 401) {
    conn.token = undefined;
    await conn.save();
    return res
      .status(409)
      .json({ error: 'Your Plex sign-in expired. Please reconnect.', reconnect: true });
  }
  console.error('Plex request failed:', err.message);
  return res.status(502).json({ error: 'Could not reach Plex right now. Please try again.' });
}

// GET /api/plex: connection status. The token is never included.
router.get('/', async (req, res) => {
  const c = await PlexConnection.findOne({ userId: req.uid });
  res.json({
    connected: Boolean(c?.token),
    serverId: c?.serverId ?? null,
    serverName: c?.serverName ?? null,
    lastSyncAt: c?.lastSyncAt ?? null,
    autoSync: c?.autoSync ?? true,
    hasHistory: (c?.lastViewedAt ?? 0) > 0,
  });
});

// POST /api/plex/pin: start signing in. Returns the plex.tv page to approve on.
router.post('/pin', async (req, res) => {
  const existing = await PlexConnection.findOne({ userId: req.uid });
  const clientId = existing?.clientId ?? randomUUID();
  const timeZone = validZone(req.body.timeZone) ? req.body.timeZone : 'UTC';

  try {
    const pin = await createPin(clientId);
    await PlexConnection.findOneAndUpdate(
      { userId: req.uid },
      { $set: { clientId, timeZone, pending: { id: pin.id, code: pin.code } } },
      { upsert: true, setDefaultsOnInsert: true }
    );
    res.json({ url: authUrl(clientId, pin.code) });
  } catch (err) {
    console.error('Could not create a Plex PIN:', err.message);
    res.status(502).json({ error: 'Could not reach Plex. Please try again.' });
  }
});

// POST /api/plex/pin/check: has the sign-in been approved yet?
router.post('/pin/check', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.pending?.id) return res.status(400).json({ error: 'Start the sign-in first.' });

  try {
    const token = await checkPin(conn.clientId, conn.pending.id, conn.pending.code);
    if (!token) return res.json({ connected: false });

    conn.token = encrypt(token);
    conn.pending = undefined;
    await conn.save();
    res.json({ connected: true });
  } catch {
    res.status(400).json({ error: 'That sign-in expired. Please start again.' });
  }
});

// GET /api/plex/servers: the servers you can use, yours or shared with you
router.get('/servers', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.token) return res.status(400).json({ error: 'Connect Plex first.' });

  try {
    const servers = await listServers(conn.clientId, decrypt(conn.token));
    res.json(
      servers.map((s) => ({ id: s.clientIdentifier, name: s.name, owned: Boolean(s.owned) }))
    );
  } catch (err) {
    handlePlexError(conn, err, res);
  }
});

// PUT /api/plex/server with { serverId }
router.put('/server', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.token) return res.status(400).json({ error: 'Connect Plex first.' });

  try {
    const servers = await listServers(conn.clientId, decrypt(conn.token));
    const server = servers.find((s) => s.clientIdentifier === req.body.serverId);
    if (!server) return res.status(400).json({ error: 'That server is not available to you.' });

    if (conn.serverId !== server.clientIdentifier) conn.lastViewedAt = 0; // a new server starts fresh
    conn.serverId = server.clientIdentifier;
    conn.serverName = server.name;
    await conn.save();
    res.json({ serverName: server.name });
  } catch (err) {
    handlePlexError(conn, err, res);
  }
});

// POST /api/plex/sync with { offset, since, startFrom }: handles one page of plays
router.post('/sync', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.token || !conn.serverId) {
    return res.status(400).json({ error: 'Connect Plex and choose a server first.' });
  }

  const offset = Number.isInteger(req.body.offset) && req.body.offset >= 0 ? req.body.offset : 0;
  const startFrom = Number.isInteger(req.body.startFrom) ? req.body.startFrom : 0;
  // The same cut-off is used for every page of one sync
  const since = Number.isInteger(req.body.since) ? req.body.since : conn.lastViewedAt || startFrom;

  try {
    const plex = await openServer(conn.clientId, decrypt(conn.token), conn.serverId);
    const result = await syncBatch({ uid: req.uid, conn, plex, offset, since });
    res.json({ ...result, since });
  } catch (err) {
    handlePlexError(conn, err, res);
  }
});

// POST /api/plex/retry-unmatched: forget the plays that couldn't be matched, so a sync tries them again
router.post('/retry-unmatched', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.serverId) return res.status(400).json({ error: 'Choose a server first.' });

  await PlexPlay.deleteMany({ userId: req.uid, serverId: conn.serverId, outcome: 'unmatched' });
  conn.lastViewedAt = 0; // start from the beginning again (plays already handled are skipped)
  await conn.save();
  res.json({ ok: true });
});

// PATCH /api/plex with { autoSync }
router.patch('/', async (req, res) => {
  await PlexConnection.updateOne({ userId: req.uid }, { $set: { autoSync: req.body.autoSync === true } });
  res.json({ autoSync: req.body.autoSync === true });
});

// DELETE /api/plex: forget the token. The record of handled plays stays, so reconnecting won't repeat things.
router.delete('/', async (req, res) => {
  await PlexConnection.deleteOne({ userId: req.uid });
  res.status(204).end();
});

export default router;