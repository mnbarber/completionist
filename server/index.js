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

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:4200' }));
app.use(express.json());

app.use('/api/completions/:id/episodes', episodesRouter);
app.use('/api/completions', completionsRouter);
app.use('/api/search', searchRouter);
app.use('/api/users', usersRouter);
app.use('/api/feed', feedRouter);
app.use('/api/browse', browseRouter);
app.use('/api/details', detailsRouter);
app.use('/api/goals', goalsRouter);
app.use('/api/stats', statsRouter);

const PORT = process.env.PORT || 3000;

mongoose
    .connect(process.env.MONGODB_URI)
    .then(async () => {
        const migrated = await Completion.updateMany(
      { status: { $exists: false } },
      { $set: { status: 'done' } }
    );
    if (migrated.modifiedCount) {
      console.log(`Migrated ${migrated.modifiedCount} entries to status "done"`);
    }

        app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    })
    .catch((err) => {
        console.error('Error connecting to MongoDB:', err);
        process.exit(1);
    });