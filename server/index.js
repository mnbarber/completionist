import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import completionsRouter from './routes/completions.js';
import searchRouter from './routes/search.js';
import usersRouter from './routes/users.js';
import feedRouter from './routes/feed.js';
import Completion from './models/Completion.js';
import episodesRouter from './routes/episodes.js';
import browseRouter from './routes/browse.js';
import detailsRouter from './routes/details.js';
import goalsRouter from './routes/goals.js';
import statsRouter from './routes/stats.js';
import gridsRouter from './routes/grids.js';
import importRouter from './routes/import.js';
import Watch from './models/Watch.js';
import watchesRouter from './routes/watches.js';
import reviewsRouter from './routes/reviews.js';
import { migrateReviews } from './lib/migrateReviews.js';
import plexRouter from './routes/plex.js';
import recommendationsRouter from './routes/recommendations.js';
import listsRouter from './routes/lists.js';
import ratingsRouter from './routes/ratings.js';
import personRouter from './routes/person.js';
import notificationsRouter from './routes/notifications.js';
import collectionsRouter from './routes/collections.js';
import hardcoverRouter from './routes/hardcover.js';
import steamRouter from './routes/steam.js';
import recapRouter from './routes/recap.js';
import badgesRouter from './routes/badges.js';
import { flagEveryone } from './lib/anime.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:4200' }));
app.use(express.json());

app.use('/api', watchesRouter);
app.use('/api/completions/:id/episodes', episodesRouter);
app.use('/api/completions', completionsRouter);
app.use('/api/search', searchRouter);
app.use('/api/users', usersRouter);
app.use('/api/feed', feedRouter);
app.use('/api/browse', browseRouter);
app.use('/api/details', detailsRouter);
app.use('/api/goals', goalsRouter);
app.use('/api/stats', statsRouter);
app.use('/api/grids', gridsRouter);
app.use('/api/import', importRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/plex', plexRouter);
app.use('/api/recommendations', recommendationsRouter);
app.use('/api/lists', listsRouter);
app.use('/api/ratings', ratingsRouter);
app.use('/api/person', personRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/collections', collectionsRouter);
app.use('/api/hardcover', hardcoverRouter);
app.use('/api/steam', steamRouter);
app.use('/api/recap', recapRouter);
app.use('/api/badges', badgesRouter);

const PORT = process.env.PORT || 3000;

mongoose
  .connect(process.env.MONGODB_URI)
  .then(async () => {
        // One-time migration: finished entries from before watches existed get a first watch
    const unmigrated = await Completion.find({
      status: 'done',
      userId: { $type: 'string' }, // skips leftovers from before accounts existed
      $or: [{ watchCount: { $exists: false } }, { watchCount: 0 }],
    });

    let created = 0;
    for (const c of unmigrated) {
      try {
        if (!(await Watch.exists({ completionId: c.id }))) {
          await Watch.create({
            userId: c.userId,
            completionId: c.id,
            mediaType: c.mediaType,
            rating: c.rating,
            finishedOn: c.finishedOn,
            rewatch: c.rewatch,
            notes: c.notes,
          });
          created++;
        }
        await Completion.updateOne(
          { _id: c._id },
          { $set: { watchCount: await Watch.countDocuments({ completionId: c.id }) } }
        );
      } catch (err) {
        console.error(`Could not migrate "${c.title}" (${c.id}): ${err.message}`);
      }
    }
    if (created > 0) console.log(`Created a first watch for ${created} finished entries`);

    await migrateReviews();

    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

    // Sort existing shows and films into anime or not, without holding up the start
    flagEveryone().catch((err) => console.error('Anime check failed:', err.message));
  })
  .catch((err) => {
    console.error("Error connecting to MongoDB:", err);
    process.exit(1);
  });