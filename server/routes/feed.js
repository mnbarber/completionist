import { Router } from 'express';
import Completion from '../models/Completion.js';
import Follow from '../models/Follow.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// GET /api/feed: recent completions from people I follow
router.get('/', async (req, res) => {
  const follows = await Follow.find({ followerId: req.uid });
  const followingIds = follows.map((f) => f.followingId);
  if (followingIds.length === 0) return res.json([]);

  const completions = await Completion.find({ 
      userId: { $in: followingIds },
      status: 'done',
    })
    .sort({ createdAt: -1 })
    .limit(30);

  const users = await User.find({ uid: { $in: followingIds } });
  const nameByUid = new Map(users.map((u) => [u.uid, u.username]));

  res.json(
    completions.map((c) => ({ ...c.toJSON(), username: nameByUid.get(c.userId) }))
  );
});

export default router;