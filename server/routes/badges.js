import { Router } from 'express';
import { authUnless } from '../middleware/auth.js';
import User from '../models/User.js';
import Badge from '../models/Badge.js';
import { badgesFor } from '../lib/badges.js';

const router = Router();
router.use(authUnless((req) => req.method === 'GET' && req.path.startsWith('/user/')));

// GET /api/badges/me/new: badges you've earned but haven't been shown yet
router.get('/me/new', async (req, res) => {
  try {
    const { badges, firstTime } = await badgesFor(req.uid);
    res.json({ firstTime, badges: badges.filter((b) => b.unseen) });
  } catch (err) {
    console.error('Badge check failed:', err.message);
    res.status(502).json({ error: 'Could not check your badges right now.' });
  }
});

// POST /api/badges/me/seen: the pop-up was shown, so don't show these again
router.post('/me/seen', async (req, res) => {
  await Badge.updateMany({ userId: req.uid, seen: false }, { $set: { seen: true } });
  res.status(204).end();
});

// GET /api/badges/user/megameganx: everyone's badges are public, like their profile
router.get('/user/:username', async (req, res) => {
  const user = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('uid username').lean();
  if (!user) return res.status(404).json({ error: 'No one by that name.' });

  try {
    const { badges } = await badgesFor(user.uid);
    // Whether you've seen the pop-up is your business, not your visitors'
    res.json({
      username: user.username,
      badges: badges.map(({ unseen, ...b }) => (user.uid === req.uid ? { ...b, unseen } : b)),
    });
  } catch (err) {
    console.error('Badges failed:', err.message);
    res.status(502).json({ error: 'Could not load badges right now.' });
  }
});

export default router;
