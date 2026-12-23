import Badge from '../models/Badge.js';
import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import Follow from '../models/Follow.js';
import Goal from '../models/Goal.js';
import HardcoverConnection from '../models/HardcoverConnection.js';
import SteamConnection from '../models/SteamConnection.js';
import List from '../models/List.js';
import PlexConnection from '../models/PlexConnection.js';
import Review from '../models/Review.js';
import Watch from '../models/Watch.js';
import { collectionIdsFor, movieCollection } from './collections.js';
import { mapLimit } from './async.js';

// Every badge there is. `tiers` are the thresholds for bronze, silver, gold and prismatic;
// a badge with one threshold has no tiers. `goal` explains a threshold, with {n} for the number
// (or a pair: the wording for one, then for more).
// `icon` names the pixel art the browser draws.
export const BADGES = [
  { key: 'first', name: 'First of many', icon: 'check', tiers: [1], goal: 'Finish your first movie, show, book, or game', metric: 'totalDone' },
  { key: 'movies', name: 'Film buff', icon: 'clapper', tiers: [10, 50, 100, 250], goal: 'Finish {n} movies', metric: 'movie' },
  { key: 'shows', name: 'Couch captain', icon: 'tv', tiers: [5, 25, 50, 100], goal: 'Finish {n} shows', metric: 'tv' },
  { key: 'books', name: 'Bookworm', icon: 'book', tiers: [5, 25, 50, 100], goal: 'Finish {n} books', metric: 'book' },
  { key: 'games', name: 'Player one', icon: 'controller', tiers: [5, 25, 50, 100], goal: 'Finish {n} games', metric: 'game' },
  { key: 'anime', name: 'Otaku', icon: 'sakura', tiers: [5, 25, 50, 100], goal: 'Finish {n} anime', metric: 'animeDone' },
  { key: 'anime-films', name: 'Anime night', icon: 'onigiri', tiers: [3, 10, 25, 50], goal: 'Finish {n} anime films', metric: 'animeFilms' },
  { key: 'anime-episodes', name: 'Just one more episode', icon: 'dango', tiers: [100, 500, 1000, 2500], goal: 'Watch {n} anime episodes', metric: 'animeEpisodes' },
  { key: 'long-haul', name: 'Long haul', icon: 'ramen', tiers: [50, 100, 250, 500], goal: 'Watch {n} episodes of one anime', metric: 'animeLongest' },
  { key: 'variety', name: 'Renaissance', icon: 'squares', tiers: [4], goal: 'Finish a movie, a show, a book, and a game', metric: 'typesDone' },
  { key: 'collections', name: 'Completionist', icon: 'trophy', tiers: [1, 3, 5, 10], goal: ['Complete a movie collection', 'Complete {n} movie collections'], metric: 'collections' },
  { key: 'critic', name: 'Critic', icon: 'bubble', tiers: [1, 10, 50, 100], goal: ['Write a review', 'Write {n} reviews'], metric: 'reviews' },
  { key: 'loved', name: 'Crowd favorite', icon: 'heart', tiers: [5, 20, 50], goal: 'Get {n} likes on one review', metric: 'maxLikes' },
  { key: 'again', name: 'Once more', icon: 'loop', tiers: [1], goal: 'Log a rewatch, reread, or replay', metric: 'repeats' },
  { key: 'masterpiece', name: 'Masterpiece', icon: 'star', tiers: [1], goal: 'Give something five stars', metric: 'fiveStars' },
  { key: 'tough', name: 'Tough crowd', icon: 'cloud', tiers: [1], goal: 'Give something half a star', metric: 'halfStars' },
  { key: 'binge', name: 'Binge mode', icon: 'popcorn', tiers: [10], goal: 'Watch {n} episodes in one day', metric: 'bingeDay' },
  { key: 'marathon', name: 'Marathon month', icon: 'flame', tiers: [10, 20, 30], goal: 'Finish {n} things in one month', metric: 'bestMonth' },
  { key: 'yearround', name: 'All year round', icon: 'calendar', tiers: [12], goal: 'Finish something in every month of a year', metric: 'monthsInYear' },
  { key: 'goals', name: 'Goal getter', icon: 'flag', tiers: [1, 3, 5], goal: ['Meet a yearly goal', 'Meet {n} yearly goals'], metric: 'goalsMet' },
  { key: 'curator', name: 'Curator', icon: 'list', tiers: [10], goal: 'Make a list with {n} things on it', metric: 'biggestList' },
  { key: 'social', name: 'Social butterfly', icon: 'butterfly', tiers: [10], goal: 'Follow {n} people', metric: 'following' },
  { key: 'famous', name: 'Fan club', icon: 'crown', tiers: [10, 50, 100], goal: 'Get {n} followers', metric: 'followers' },
  { key: 'plugged', name: 'Plugged in', icon: 'plug', tiers: [1], goal: 'Connect Plex, Hardcover or Steam', metric: 'connections' },
];

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold', 'Prismatic'];

// How many movie collections you've finished every released film of
async function completedCollections(uid, doneMovieIds) {
  if (doneMovieIds.length === 0) return 0;
  const done = new Set(doneMovieIds);
  const links = await collectionIdsFor(doneMovieIds);
  const ids = [...new Set([...links.values()].filter((id) => id != null))];
  const collections = await mapLimit(ids, 6, (id) => movieCollection(id).catch(() => null));

  return collections.filter((c) => {
    const released = c?.parts.filter((p) => p.released) ?? [];
    return released.length >= 2 && released.every((p) => done.has(p.externalId));
  }).length;
}

// Episodes logged of each anime show in someone's library, whatever its status
async function animeEpisodeCounts(uid) {
  const shows = await Completion.find({ userId: uid, mediaType: 'tv', anime: true }).select('_id').lean();
  if (shows.length === 0) return [];
  return EpisodeLog.aggregate([
    { $match: { userId: uid, completionId: { $in: shows.map((s) => String(s._id)) } } },
    { $group: { _id: '$completionId', n: { $sum: 1 } } },
  ]);
}

// Everything the badges measure, worked out from what's already in the database
export async function measure(uid) {
  const [done, watches, reviews, topReview, bingeDays, goals, lists, following, followers, plex, hardcover, steam, animeEpisodes] =
    await Promise.all([
      Completion.find({ userId: uid, status: 'done' }).select('mediaType externalId anime').lean(),
      Watch.find({ userId: uid }).select('mediaType finishedOn rating rewatch').lean(),
      Review.countDocuments({ userId: uid }),
      Review.findOne({ userId: uid }).sort({ likeCount: -1 }).select('likeCount').lean(),
      EpisodeLog.aggregate([
        { $match: { userId: uid, watchedAt: { $type: 'date' } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$watchedAt' } }, n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: 1 },
      ]),
      Goal.find({ userId: uid }).lean(),
      List.aggregate([{ $match: { userId: uid } }, { $project: { n: { $size: '$items' } } }, { $sort: { n: -1 } }, { $limit: 1 }]),
      Follow.countDocuments({ followerId: uid }),
      Follow.countDocuments({ followingId: uid }),
      PlexConnection.exists({ userId: uid, token: { $type: 'string' } }),
      HardcoverConnection.exists({ userId: uid, token: { $type: 'string' } }),
      SteamConnection.exists({ userId: uid, steamId: { $type: 'string' } }),
      animeEpisodeCounts(uid),
    ]);

  const byType = { movie: 0, tv: 0, book: 0, game: 0 };
  for (const c of done) byType[c.mediaType]++;

  // Months and years from dated logs. Year-only dates still count toward goals.
  const perMonth = new Map();
  const monthsByYear = new Map();
  for (const w of watches) {
    const month = w.finishedOn?.length >= 7 ? w.finishedOn.slice(0, 7) : null;
    if (!month) continue;
    perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
    const year = month.slice(0, 4);
    if (!monthsByYear.has(year)) monthsByYear.set(year, new Set());
    monthsByYear.get(year).add(month);
  }

  const goalsMet = goals.filter((g) => {
    const count = watches.filter(
      (w) => w.mediaType === g.mediaType && w.finishedOn?.startsWith(String(g.year))
    ).length;
    return count >= g.target;
  }).length;

  const anime = done.filter((c) => c.anime);
  const movieIds = done.filter((c) => c.mediaType === 'movie' && c.externalId).map((c) => c.externalId);

  return {
    totalDone: done.length,
    ...byType,
    typesDone: Object.values(byType).filter((n) => n > 0).length,
    animeDone: anime.length,
    animeFilms: anime.filter((c) => c.mediaType === 'movie').length,
    animeEpisodes: animeEpisodes.reduce((sum, c) => sum + c.n, 0),
    animeLongest: Math.max(0, ...animeEpisodes.map((c) => c.n)),
    collections: await completedCollections(uid, movieIds).catch(() => 0),
    reviews,
    maxLikes: topReview?.likeCount ?? 0,
    repeats: watches.filter((w) => w.rewatch).length,
    fiveStars: watches.filter((w) => w.rating === 5).length,
    halfStars: watches.filter((w) => w.rating === 0.5).length,
    bingeDay: bingeDays[0]?.n ?? 0,
    bestMonth: Math.max(0, ...perMonth.values()),
    monthsInYear: Math.max(0, ...[...monthsByYear.values()].map((s) => s.size)),
    goalsMet,
    biggestList: lists[0]?.n ?? 0,
    following,
    followers,
    connections: (plex ? 1 : 0) + (hardcover ? 1 : 0) + (steam ? 1 : 0),
  };
}

// Work out someone's badges, save any newly earned ones, and describe them all for the page
export async function badgesFor(uid) {
  const [values, stored] = await Promise.all([measure(uid), Badge.find({ userId: uid }).lean()]);
  const have = new Map(stored.map((b) => [`${b.key}:${b.tier}`, b]));
  const firstTime = stored.length === 0;

  const fresh = [];
  for (const def of BADGES) {
    const value = values[def.metric] ?? 0;
    def.tiers.forEach((threshold, i) => {
      const tier = i + 1;
      if (value >= threshold && !have.has(`${def.key}:${tier}`)) {
        fresh.push({ userId: uid, key: def.key, tier, earnedAt: new Date(), seen: false });
      }
    });
  }
  if (fresh.length) {
    // ordered: false, so a race with another request just skips the duplicates
    await Badge.insertMany(fresh, { ordered: false }).catch((err) => {
      if (err.code !== 11000 && !err.writeErrors) throw err;
    });
    for (const b of fresh) have.set(`${b.key}:${b.tier}`, b);
  }

  const badges = BADGES.map((def) => {
    const value = values[def.metric] ?? 0;
    const earned = def.tiers.map((_, i) => have.get(`${def.key}:${i + 1}`)).filter(Boolean);
    const top = earned.at(-1);
    const nextThreshold = def.tiers[earned.length] ?? null;
    return {
      key: def.key,
      name: def.name,
      icon: def.icon,
      tiered: def.tiers.length > 1,
      tier: top?.tier ?? 0,
      tierName: def.tiers.length > 1 && top ? TIER_NAMES[top.tier - 1] : null,
      earnedAt: top?.earnedAt ?? null,
      // What you did for the tier you have, and what the next one asks for
      description: top ? goalText(def, def.tiers[top.tier - 1]) : goalText(def, def.tiers[0]),
      next: nextThreshold ? { goal: goalText(def, nextThreshold), value: Math.min(value, nextThreshold), target: nextThreshold } : null,
      unseen: Boolean(top && earned.some((b) => !b.seen)),
    };
  });

  return { badges, firstTime, freshCount: fresh.length };
}

// A goal can have a separate wording for one: "Write a review", "Write 10 reviews"
const goalText = (def, n) => {
  const [one, many] = Array.isArray(def.goal) ? def.goal : [def.goal, def.goal];
  return (n === 1 ? one : many).replace('{n}', n);
};
