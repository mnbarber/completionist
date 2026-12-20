import { Router } from 'express';
import User from '../models/User.js';
import Watch from '../models/Watch.js';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { recapFor } from '../lib/recap.js';

const router = Router();
router.use(authUnless(readsArePublic));

const MIN_FINISHED = 3; // a recap needs a little something to celebrate

const findUser = (username) => User.findOne({ username: String(username).toLowerCase() });

// GET /api/recap/:username: the years someone has a recap for, newest first
router.get('/:username', async (req, res) => {
  const user = await findUser(req.params.username);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const years = await Watch.aggregate([
    { $match: { userId: user.uid, finishedOn: { $regex: '^\\d{4}' } } },
    { $group: { _id: { $substr: ['$finishedOn', 0, 4] }, n: { $sum: 1 } } },
    { $match: { n: { $gte: MIN_FINISHED } } },
    { $sort: { _id: -1 } },
  ]);
  const now = new Date().getFullYear();
  res.json(years.map((y) => Number(y._id)).filter((y) => y >= 1900 && y <= now));
});

// GET /api/recap/:username/:year: the whole story
router.get('/:username/:year', async (req, res) => {
  const year = Number(req.params.year);
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) {
    return res.status(400).json({ error: 'Pick a year up to this one.' });
  }
  const user = await findUser(req.params.username);
  if (!user) return res.status(404).json({ error: 'User not found' });

  try {
    const recap = await recapFor(user.uid, year);
    if (recap.totals.all < MIN_FINISHED && recap.totals.episodes < 10) {
      return res.status(404).json({ error: `Not enough logged in ${year} for a recap yet.` });
    }
    res.json({ ...recap, username: user.username, displayName: user.displayName || null, isMe: user.uid === req.uid });
  } catch (err) {
    console.error(`Recap ${req.params.username}/${year} failed:`, err.message);
    res.status(502).json({ error: 'Could not put your recap together right now. Please try again.' });
  }
});

export default router;
