import { Router } from 'express';
import Completion from '../models/Completion.js';
import { authUnless } from '../middleware/auth.js';

const router = Router();
// Site-wide averages are public; the POST only carries a batch of ids to look up
router.use(authUnless((req) => req.path === '/averages'));

const TYPES = ['movie', 'tv', 'book', 'game'];
const MAX_ITEMS = 2000;

// Average rating from everyone on the site, for a batch of titles.
// Body: { items: [{ mediaType, externalId }] }
// Reply: { averages: { 'movie:603': { average: 4.2, count: 7 } } }
router.post('/averages', async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : null;
  if (!items) return res.status(400).json({ error: 'Send a list of items.' });
  if (items.length > MAX_ITEMS) {
    return res.status(400).json({ error: `That is too many items at once (up to ${MAX_ITEMS}).` });
  }

  const wanted = new Set();
  for (const i of items) {
    if (TYPES.includes(i?.mediaType) && typeof i?.externalId === 'string' && i.externalId) {
      wanted.add(`${i.mediaType}:${i.externalId}`);
    }
  }
  if (wanted.size === 0) return res.json({ averages: {} });

  const ids = [...new Set([...wanted].map((k) => k.slice(k.indexOf(':') + 1)))];
  const rows = await Completion.aggregate([
    { $match: { externalId: { $in: ids }, rating: { $gte: 0.5 } } },
    {
      $group: {
        _id: { mediaType: '$mediaType', externalId: '$externalId' },
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  // The same id can mean different things for different types, so keep only the pairs asked for
  const averages = {};
  for (const r of rows) {
    const key = `${r._id.mediaType}:${r._id.externalId}`;
    if (wanted.has(key)) {
      averages[key] = { average: Math.round(r.average * 100) / 100, count: r.count };
    }
  }
  res.json({ averages });
});

export default router;
