import Badge from '../models/Badge.js';
import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import Watch from '../models/Watch.js';
import { BADGES, TIER_NAMES } from './badges.js';
import { mapLimit } from './async.js';
import { cached, HOUR } from './cache.js';
import { seasonOf } from './plexSync.js';
import { achievementSchema, rawgGame } from './steam.js';
import { tmdbGet } from './tmdb.js';
import { getVolume } from './googleBooks.js';
import { OPEN_LIBRARY_ID } from './ids.js';
import SteamGame from '../models/SteamGame.js';

const DAY = 24 * HOUR;
const BULK = 5;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const tmdbMovie = (id) => cached(`tmdb-movie:${id}`, () => tmdbGet(`/movie/${id}`), DAY);
const tmdbShow = (id) => cached(`tmdb-tv:${id}`, () => tmdbGet(`/tv/${id}`), DAY);
const quietly = (promise) => promise.catch(() => null);

// A book's page count, and a genre if its categories say something more than "Fiction"
const bookInfo = (id) =>
  cached(
    `recap-book:${id}`,
    async () => {
      if (OPEN_LIBRARY_ID.test(id)) {
        const url = new URL('https://openlibrary.org/search.json');
        url.searchParams.set('q', `key:"/works/${id}"`);
        url.searchParams.set('fields', 'number_of_pages_median');
        const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        const doc = res.ok ? (await res.json()).docs?.[0] : null;
        return { pages: doc?.number_of_pages_median ?? 0, genre: null };
      }
      const info = (await getVolume(id)).volumeInfo ?? {};
      const parts = (info.categories?.[0] ?? '').split(' / ').filter((p) => p && p !== 'General');
      const genre = parts[1] ?? parts[0] ?? null;
      return { pages: info.pageCount ?? 0, genre: genre && !/^(Fiction|Nonfiction)$/i.test(genre) ? genre : null };
    },
    7 * DAY
  );

const isTmdbId = (id) => /^\d+$/.test(id ?? '');

const itemOf = (entry, extra = {}) => ({
  id: entry.id,
  mediaType: entry.mediaType,
  externalId: entry.externalId ?? null,
  title: entry.title,
  year: entry.year ?? null,
  posterUrl: entry.posterUrl ?? null,
  ...extra,
});

// Days in a row with something finished or watched
function longestStreak(days) {
  const sorted = [...days].sort();
  let best = { days: 0, from: null, to: null };
  let run = 0;
  let start = null;
  let prev = null;
  for (const day of sorted) {
    const next = prev && Date.parse(day) - Date.parse(prev) === DAY;
    run = next ? run + 1 : 1;
    if (!next) start = day;
    if (run > best.days) best = { days: run, from: start, to: day };
    prev = day;
  }
  return best;
}

// A personality from how you rated and what you did, checked in this order
function personaFor({ totals, ratings, episodes, rewatchShare, typesUsed, nightOwl }) {
  const rules = [
    [episodes >= 500, 'The Binge Monster', `${episodes.toLocaleString('en-US')} episodes. "Just one more" was a lie you told a lot.`],
    [ratings.count >= 10 && ratings.average >= 4.2, 'The Hype Machine', 'You love what you love, and you love almost everything.'],
    [ratings.count >= 10 && ratings.average <= 3, 'The Tough Critic', 'Five stars have to be earned with you, and few ever did.'],
    [rewatchShare >= 0.25, 'The Comfort Rewatcher', 'Why gamble on something new when the old favorites never miss?'],
    [typesUsed >= 4, 'The Omnivore', 'Movies, shows, books and games. You refuse to pick a lane.'],
    [totals.all >= 100, 'The Completionist', 'You finish things. Lots of things. It is kind of your whole deal.'],
    [nightOwl, 'The Weekend Warrior', 'Saturdays and Sundays were made for this.'],
  ];
  const hit = rules.find(([when]) => when);
  const [, name, blurb] = hit ?? [true, 'The Fair Judge', 'Balanced, thoughtful, and always honest about the stars.'];
  return { name, blurb };
}

/**
 * Everything for one person's year, for the recap story. Heavy the first time (it looks up
 * runtimes and genres), so it's kept for a while.
 */
export function recapFor(uid, year) {
  const thisYear = new Date().getFullYear() === year;
  return cached(`recap:${uid}:${year}`, () => buildRecap(uid, year), thisYear ? 3 * HOUR : 7 * DAY);
}

async function buildRecap(uid, year) {
  const prefix = String(year);
  const [watches, episodeLogs, badges] = await Promise.all([
    Watch.find({ userId: uid, finishedOn: { $regex: `^${prefix}` } }).lean(),
    EpisodeLog.find({
      userId: uid,
      watchedAt: { $gte: new Date(`${year}-01-01T00:00:00Z`), $lt: new Date(`${year + 1}-01-01T00:00:00Z`) },
    }).lean(),
    Badge.find({
      userId: uid,
      earnedAt: { $gte: new Date(`${year}-01-01T00:00:00Z`), $lt: new Date(`${year + 1}-01-01T00:00:00Z`) },
    }).lean(),
  ]);

  const ids = [...new Set([...watches.map((w) => w.completionId), ...episodeLogs.map((l) => l.completionId)])];
  const entries = await Completion.find({ _id: { $in: ids }, userId: uid });
  const byId = new Map(entries.map((e) => [e.id, e]));
  const logs = watches.filter((w) => byId.has(w.completionId));
  const known = episodeLogs.filter((l) => byId.has(l.completionId));

  // Five or more episodes of one show in the same minute were marked all at once ("I've seen
  // this season"), not watched, so they don't count toward hours or binges
  const minuteKey = (l) => `${l.completionId}:${l.watchedAt.toISOString().slice(0, 16)}`;
  const perMinute = new Map();
  for (const l of known) perMinute.set(minuteKey(l), (perMinute.get(minuteKey(l)) ?? 0) + 1);
  const eps = known.filter((l) => perMinute.get(minuteKey(l)) < BULK);
  const caughtUp = known.length - eps.length;

  // ---- Totals ----
  const totals = { all: logs.length, movie: 0, tv: 0, book: 0, game: 0 };
  for (const w of logs) totals[w.mediaType]++;
  const rewatches = logs.filter((w) => w.rewatch).length;
  const distinct = new Set(logs.map((w) => w.completionId)).size;

  // ---- When ----
  const day = (w) => (w.finishedOn?.length === 10 ? w.finishedOn : null);
  const epDay = (l) => l.watchedAt.toISOString().slice(0, 10);
  const months = Array.from({ length: 12 }, () => 0);
  const monthEpisodes = Array.from({ length: 12 }, () => 0);
  for (const w of logs) {
    const m = Number(w.finishedOn.slice(5, 7));
    if (m >= 1 && m <= 12) months[m - 1]++;
  }
  for (const l of eps) monthEpisodes[l.watchedAt.getUTCMonth()]++;

  const activity = months.map((n, i) => n + monthEpisodes[i] / 10); // ten episodes weigh like one finish
  const topIndex = activity.indexOf(Math.max(...activity));
  const topMonth = activity[topIndex] > 0
    ? { month: MONTHS[topIndex], finished: months[topIndex], episodes: monthEpisodes[topIndex] }
    : null;

  const perDay = new Map();
  for (const w of logs) if (day(w)) perDay.set(day(w), [...(perDay.get(day(w)) ?? []), w]);
  const [bestDate, bestLogs] = [...perDay.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  const bestDay = bestLogs?.length >= 2
    ? { date: bestDate, count: bestLogs.length, items: bestLogs.map((w) => itemOf(byId.get(w.completionId))).slice(0, 6) }
    : null;

  const activeDays = new Set([...logs.map(day).filter(Boolean), ...eps.map(epDay)]);
  const streak = longestStreak(activeDays);
  const weekendShare =
    logs.filter((w) => day(w) && [0, 6].includes(new Date(`${day(w)}T12:00:00Z`).getUTCDay())).length /
    Math.max(1, logs.filter(day).length);

  const dated = logs.filter(day).sort((a, b) => day(a).localeCompare(day(b)));
  const first = dated[0] ? itemOf(byId.get(dated[0].completionId), { finishedOn: day(dated[0]) }) : null;
  const last = dated.at(-1) ? itemOf(byId.get(dated.at(-1).completionId), { finishedOn: day(dated.at(-1)) }) : null;

  // ---- Shows ----
  const epsByShow = new Map();
  for (const l of eps) epsByShow.set(l.completionId, [...(epsByShow.get(l.completionId) ?? []), l]);
  const [topShowId, topShowEps] = [...epsByShow.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  const topShow = topShowId ? { item: itemOf(byId.get(topShowId)), episodes: topShowEps.length } : null;

  let binge = null;
  for (const [showId, list] of epsByShow) {
    const counts = new Map();
    for (const l of list) counts.set(epDay(l), (counts.get(epDay(l)) ?? 0) + 1);
    for (const [date, n] of counts) {
      if (!binge || n > binge.episodes) binge = { item: itemOf(byId.get(showId)), date, episodes: n };
    }
  }
  if (binge && binge.episodes < 3) binge = null;

  // ---- Ratings ----
  const rated = logs.filter((w) => w.rating);
  const distribution = Array.from({ length: 10 }, (_, i) => rated.filter((w) => w.rating === (i + 1) / 2).length);
  const average = rated.length ? Math.round((rated.reduce((s, w) => s + w.rating, 0) / rated.length) * 100) / 100 : null;
  const ratings = { count: rated.length, average, distribution };

  // Your top five: highest rated, then most recent
  const bestPerTitle = new Map();
  for (const w of rated) {
    const prev = bestPerTitle.get(w.completionId);
    if (!prev || w.rating > prev.rating || (w.rating === prev.rating && (w.finishedOn ?? '') > (prev.finishedOn ?? ''))) {
      bestPerTitle.set(w.completionId, w);
    }
  }
  const favorites = [...bestPerTitle.values()]
    .sort((a, b) => b.rating - a.rating || (b.finishedOn ?? '').localeCompare(a.finishedOn ?? ''))
    .slice(0, 5)
    .map((w) => itemOf(byId.get(w.completionId), { rating: w.rating }));

  // Most times through one title this year
  const perTitle = new Map();
  for (const w of logs) perTitle.set(w.completionId, (perTitle.get(w.completionId) ?? 0) + 1);
  const [againId, againTimes] = [...perTitle.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  const mostRewatched = againTimes >= 2 ? { item: itemOf(byId.get(againId)), times: againTimes } : null;

  // Your hottest take: where your rating is furthest from everyone else's
  let hotTake = null;
  const ratedEntries = [...bestPerTitle.keys()].map((id) => byId.get(id)).filter((e) => e.externalId && e.rating);
  if (ratedEntries.length) {
    const others = await Completion.aggregate([
      {
        $match: {
          userId: { $ne: uid },
          rating: { $type: 'number' },
          externalId: { $in: [...new Set(ratedEntries.map((e) => e.externalId))] },
        },
      },
      { $group: { _id: { t: '$mediaType', x: '$externalId' }, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
    ]);
    const theirs = new Map(others.map((o) => [`${o._id.t}:${o._id.x}`, o]));
    for (const e of ratedEntries) {
      const o = theirs.get(`${e.mediaType}:${e.externalId}`);
      if (!o) continue;
      const diff = e.rating - o.avg;
      // More raters make a better take: prefer two or more, then the biggest gap
      const better = !hotTake || (o.n >= 2) > (hotTake.raters >= 2) ||
        ((o.n >= 2) === (hotTake.raters >= 2) && Math.abs(diff) > Math.abs(hotTake.diff));
      if (Math.abs(diff) >= 1 && better) {
        hotTake = { item: itemOf(e), yours: e.rating, theirs: Math.round(o.avg * 10) / 10, raters: o.n, diff };
      }
    }
  }

  // ---- Time and genres (looked up, so best effort) ----
  const genreCounts = new Map();
  const addGenres = (names) => {
    for (const g of names ?? []) genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
  };

  let movieMinutes = 0;
  await mapLimit(logs.filter((w) => w.mediaType === 'movie'), 8, async (w) => {
    const e = byId.get(w.completionId);
    if (!isTmdbId(e.externalId)) return;
    const m = await quietly(tmdbMovie(e.externalId));
    movieMinutes += m?.runtime ?? 0;
    addGenres(m?.genres?.map((g) => g.name));
  });

  const showIds = [...new Set([...epsByShow.keys(), ...logs.filter((w) => w.mediaType === 'tv').map((w) => w.completionId)])];
  await mapLimit(showIds, 6, async (id) => {
    const e = byId.get(id);
    if (!isTmdbId(e.externalId)) return;
    const s = await quietly(tmdbShow(e.externalId));
    addGenres(s?.genres?.map((g) => g.name.replace(' & ', ' and ')));
  });

  let episodeMinutes = 0;
  const seasonKeys = [...new Set(eps.map((l) => `${byId.get(l.completionId).externalId}:${l.seasonNumber}`))].filter(
    (k) => isTmdbId(k.split(':')[0])
  );
  const seasons = new Map();
  await mapLimit(seasonKeys, 6, async (k) => {
    const [show, number] = k.split(':');
    seasons.set(k, await quietly(seasonOf(show, Number(number))));
  });
  for (const l of eps) {
    const season = seasons.get(`${byId.get(l.completionId).externalId}:${l.seasonNumber}`);
    const ep = season?.episodes?.find((x) => x.episode_number === l.episodeNumber);
    episodeMinutes += ep?.runtime || 40; // most shows run about this long when TMDB doesn't say
  }

  await mapLimit(logs.filter((w) => w.mediaType === 'game'), 6, async (w) => {
    const e = byId.get(w.completionId);
    if (!/^\d+$/.test(e.externalId ?? '')) return;
    const g = await quietly(rawgGame(e.externalId));
    addGenres(g?.genres?.map((x) => x.name));
  });

  // ---- Books ----
  const latestFirst = (list) => [...list].sort((a, b) => (b.finishedOn ?? '').localeCompare(a.finishedOn ?? ''));
  const distinctOf = (list) => {
    const seen = new Set();
    return list.filter((w) => !seen.has(w.completionId) && seen.add(w.completionId));
  };
  const topRated = (list) =>
    [...list].filter((w) => w.rating).sort((a, b) => b.rating - a.rating || (b.finishedOn ?? '').localeCompare(a.finishedOn ?? ''))[0];

  let books = null;
  const bookLogs = logs.filter((w) => w.mediaType === 'book');
  if (bookLogs.length) {
    const pagesBy = new Map();
    await mapLimit(distinctOf(bookLogs), 6, async (w) => {
      const e = byId.get(w.completionId);
      if (!e.externalId) return;
      const info = await quietly(bookInfo(e.externalId));
      pagesBy.set(w.completionId, info?.pages ?? 0);
      if (info?.genre) addGenres([info.genre]);
    });
    const pages = bookLogs.reduce((sum, w) => sum + (pagesBy.get(w.completionId) ?? 0), 0);
    const [longestId, longestPages] = [...pagesBy.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    const top = topRated(bookLogs);
    books = {
      count: bookLogs.length,
      pages,
      covers: latestFirst(distinctOf(bookLogs)).slice(0, 8).map((w) => itemOf(byId.get(w.completionId))),
      top: top ? itemOf(byId.get(top.completionId), { rating: top.rating }) : null,
      longest: longestPages > 0 ? { item: itemOf(byId.get(longestId)), pages: longestPages } : null,
    };
  }

  // ---- Games ----
  let games = null;
  const gameLogs = logs.filter((w) => w.mediaType === 'game');
  if (gameLogs.length) {
    const finished = distinctOf(gameLogs);
    // Finished with every Steam achievement
    const ledgers = await SteamGame.find({
      userId: uid,
      completionId: { $in: finished.map((w) => w.completionId) },
      total: { $gt: 0 },
    }).select('total unlocks');
    const perfect = ledgers.filter((g) => g.unlocks.length >= g.total).length;
    const top = topRated(gameLogs);
    games = {
      count: gameLogs.length,
      covers: latestFirst(finished).slice(0, 9).map((w) => itemOf(byId.get(w.completionId))),
      top: top ? itemOf(byId.get(top.completionId), { rating: top.rating }) : null,
      perfect,
    };
  }

  // ---- Steam achievements unlocked this year ----
  const achievements = await steamAchievements(uid, year);

  const genres = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  // ---- Badges ----
  const highest = new Map();
  for (const b of badges) if ((highest.get(b.key)?.tier ?? 0) < b.tier) highest.set(b.key, b);
  const earned = [...highest.values()]
    .map((b) => {
      const def = BADGES.find((d) => d.key === b.key);
      if (!def) return null;
      const tiered = def.tiers.length > 1;
      return { key: b.key, tier: b.tier, tiered, name: def.name, icon: def.icon, tierName: tiered ? TIER_NAMES[b.tier - 1] : null };
    })
    .filter(Boolean)
    .sort((a, b) => b.tier - a.tier);

  const typesUsed = ['movie', 'tv', 'book', 'game'].filter((t) => totals[t] > 0 || (t === 'tv' && eps.length)).length;
  const persona = personaFor({
    totals,
    ratings,
    episodes: eps.length,
    rewatchShare: rewatches / Math.max(1, logs.length),
    typesUsed,
    nightOwl: weekendShare >= 0.5 && logs.length >= 10,
  });

  return {
    year,
    totals: { ...totals, episodes: eps.length, caughtUp, rewatches, titles: distinct },
    minutes: { movies: movieMinutes, episodes: episodeMinutes },
    months,
    monthEpisodes,
    topMonth,
    bestDay,
    streak: streak.days >= 2 ? streak : null,
    first,
    last,
    topShow,
    binge,
    ratings,
    favorites,
    mostRewatched,
    hotTake,
    genres,
    books,
    games,
    achievements,
    badges: earned,
    persona,
  };
}

// Every Steam achievement unlocked in the year: how many, the rarest, and a wall of icons
async function steamAchievements(uid, year) {
  const from = Date.UTC(year, 0, 1) / 1000;
  const to = Date.UTC(year + 1, 0, 1) / 1000;
  const ledgers = await SteamGame.find({ userId: uid, 'unlocks.t': { $gte: from, $lt: to } }).lean();
  if (ledgers.length === 0) return null;

  const unlocked = [];
  let perfect = 0;
  const perGame = [];
  await mapLimit(ledgers, 6, async (g) => {
    const mine = g.unlocks.filter((u) => u.t >= from && u.t < to);
    const schema = await quietly(achievementSchema(g.appId));
    const byKey = new Map((schema ?? []).map((a) => [a.key, a]));
    for (const u of mine) {
      const a = byKey.get(u.n);
      if (a) unlocked.push({ name: a.name, description: a.description, icon: a.icon, percent: a.percent, game: g.name, t: u.t });
    }
    perGame.push({ game: g.name, rawgId: g.rawgId, count: mine.length });
    // Finished every achievement, with the last one this year
    if (g.total > 0 && g.unlocks.length >= g.total && Math.max(...g.unlocks.map((u) => u.t)) >= from) perfect++;
  });
  if (unlocked.length === 0) return null;

  perGame.sort((a, b) => b.count - a.count);
  const top = perGame[0];
  let topPoster = null;
  if (top.rawgId) topPoster = (await quietly(rawgGame(top.rawgId)))?.background_image ?? null;

  const rarest = unlocked
    .filter((a) => a.percent !== null)
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 3)
    .map(({ t, ...a }) => a);

  return {
    count: unlocked.length,
    games: perGame.filter((g) => g.count > 0).length,
    perfect,
    topGame: { name: top.game, count: top.count, posterUrl: topPoster },
    rarest,
    // In the order you earned them, at most 60
    wall: unlocked
      .sort((a, b) => a.t - b.t)
      .filter((_, i, list) => list.length <= 60 || i % Math.ceil(list.length / 60) === 0)
      .slice(0, 60)
      .map((a) => ({ name: a.name, game: a.game, icon: a.icon })),
  };
}
