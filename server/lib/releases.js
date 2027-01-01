import Completion from '../models/Completion.js';
import User from '../models/User.js';
import EpisodeLog from '../models/EpisodeLog.js';
import ReleaseAlert from '../models/ReleaseAlert.js';
import ReleaseCheck from '../models/ReleaseCheck.js';
import { tmdbGet } from './tmdb.js';
import { tmdbImage } from './media.js';
import { hcQuery, toGoogle } from './hardcover.js';
import { getVolume, httpsUrl } from './googleBooks.js';
import { rawgGame } from './steam.js';
import { rawgGet } from './rawg.js';
import { cached, forget, HOUR } from './cache.js';
import { mapLimit } from './async.js';

// Release alerts: new seasons of shows you watch, new books by authors you read, new games in
// series you play, and the books and games on your want list coming out.
//
// The server sleeps when nobody's around, so nothing runs on a timer. Instead each person's
// library is checked when they're on the site, at most every CHECK_EVERY. Lookups are cached,
// so people who follow the same show share one request.

const CHECK_EVERY = 12 * HOUR;
const DAY = 24 * HOUR;
const RECENT_DAYS = 14; // "out now" only for things that came out in the last two weeks
const AHEAD_DAYS = 365; // and "coming" only for the next year, which skips placeholder dates
const MAX_NEW = 20; // most alerts one check adds, so a first check doesn't flood the bell

// Caps on how much of a big library gets looked at
const MAX_SHOWS = 150;
const MAX_AUTHORS = 40;
const MAX_SERIES = 40;
const MAX_WANTS = 60;

// Hardcover lists every edition, translation and box set, mostly with few readers
const MIN_BOOK_READERS = 20;
const NOT_A_NEW_BOOK =
  /\b(collection|box(ed)? ?set|books? set|set of|dramati[sz]ed|adaptation|omnibus|sampler|summary|study guide|coloring|colouring|journal|calendar)\b/i;

// Announced books with no real title yet: "Untitled", "Untitled Novel", "Book 3", "TBA"
const PLACEHOLDER = /^(untitled\b.*|tba|tbd|book \d+|.*\(untitled\))$/i;

// Same for RAWG: fan projects and re-releases have hardly anyone following them
const MIN_GAME_FOLLOWERS = 10;
const MIN_TBA_FOLLOWERS = 25;

const isoDay = (date) => date.toISOString().slice(0, 10);
const daysFromNow = (n) => isoDay(new Date(Date.now() + n * DAY));
const isFullDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const normalTitle = (t) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/\s*[(:].*$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// 'out' if it came out lately, 'upcoming' if it's dated within the next year, else nothing
function phaseOf(date) {
  if (!isFullDate(date)) return null;
  const today = isoDay(new Date());
  if (date <= today) return date >= daysFromNow(-RECENT_DAYS) ? 'out' : null;
  return date <= daysFromNow(AHEAD_DAYS) ? 'upcoming' : null;
}

// ---------- settings ----------

export const ALERT_KINDS = ['seasons', 'authors', 'series', 'wants'];

// Someone's settings, with anything unset counted as on
export function alertSettings(user) {
  const saved = user?.releaseAlerts ?? {};
  return Object.fromEntries(ALERT_KINDS.map((k) => [k, saved[k] !== false]));
}

// A filter for the alerts someone still wants to see, so turning one off hides what's there too
export function visibleAlerts(uid, on) {
  const hidden = [];
  if (!on.seasons) hidden.push({ kind: 'season' });
  if (!on.authors) hidden.push({ reason: 'author' });
  if (!on.series) hidden.push({ reason: 'series' });
  if (!on.wants) hidden.push({ reason: 'library', kind: { $in: ['book', 'game'] } });
  return hidden.length ? { userId: uid, $nor: hidden } : { userId: uid };
}

// ---------- when to check ----------

// Called whenever someone's bell checks in. Starts a check in the background if one is due,
// and never makes the caller wait for it.
export async function maybeCheckReleases(uid) {
  const now = new Date();
  const due = await ReleaseCheck.findOneAndUpdate(
    { userId: uid, checkedAt: { $lt: new Date(now.getTime() - CHECK_EVERY) } },
    { $set: { checkedAt: now } }
  );
  if (!due) {
    // Either checked lately, or never: the create only works the first time
    try {
      await ReleaseCheck.create({ userId: uid, checkedAt: now });
    } catch (err) {
      if (err.code === 11000) return;
      throw err;
    }
  }
  checkReleases(uid).catch((err) => console.error('Release check failed:', err.message));
}

// ---------- the check ----------

// dryRun: work out what would be sent, and return it without saving (for testing)
export async function checkReleases(uid, { dryRun = false } = {}) {
  const on = alertSettings(await User.findOne({ uid }, { releaseAlerts: 1 }).lean());
  if (!Object.values(on).some(Boolean)) return dryRun ? { found: [], picked: [] } : 0;

  const library = await Completion.find(
    { userId: uid, status: { $in: ['want', 'current', 'done'] }, externalId: { $type: 'string' } },
    { mediaType: 1, externalId: 1, status: 1, title: 1, creator: 1, updatedAt: 1 }
  )
    .sort({ updatedAt: -1 })
    .lean();
  // Dropped ones are left out above, and also never count as "already have it"
  const owned = new Set(
    (await Completion.find({ userId: uid, externalId: { $type: 'string' } }, { mediaType: 1, externalId: 1 }).lean()).map(
      (c) => `${c.mediaType}:${c.externalId}`
    )
  );
  const ownedBookTitles = new Set(
    (await Completion.find({ userId: uid, mediaType: 'book' }, { title: 1 }).lean()).map((c) => normalTitle(c.title))
  );

  // Each kind is extra: one failing (an API down, say) doesn't stop the others
  const settle = (p) => p.catch((err) => (console.error('Release lookup failed:', err.message), []));
  const found = (
    await Promise.all([
      on.seasons ? settle(newSeasons(uid, library)) : [],
      on.authors ? settle(authorBooks(library, ownedBookTitles)) : [],
      on.series ? settle(seriesGames(library, owned)) : [],
      on.wants ? settle(wantedGames(library)) : [],
      on.wants ? settle(wantedBooks(library)) : [],
    ])
  ).flat();
  if (found.length === 0) return dryRun ? { found: [], picked: [] } : 0;

  // Leave out ones already sent, and send each release once even if two checks found it
  const byKey = new Map(found.map((a) => [a.key, a]));
  const sent = new Set(
    (await ReleaseAlert.find({ userId: uid, key: { $in: [...byKey.keys()] } }, { key: 1 }).lean()).map((a) => a.key)
  );
  const fresh = [...byKey.values()].filter((a) => !sent.has(a.key));

  // Out now first, then your own things, then the soonest
  const rank = (a) => (a.phase === 'out' ? 0 : 2) + (a.reason === 'library' ? 0 : 1);
  fresh.sort((a, b) => rank(a) - rank(b) || String(a.releaseOn ?? '9').localeCompare(String(b.releaseOn ?? '9')));
  const picked = fresh.slice(0, MAX_NEW);

  // Books from Hardcover get a details link if Google Books has them too
  await mapLimit(picked, 3, async (a) => {
    if (a.hcBook) {
      const match = await toGoogle(a.hcBook).catch(() => null);
      if (match?.externalId) {
        a.externalId = match.externalId;
        a.posterUrl = a.posterUrl ?? match.posterUrl ?? null;
      }
      delete a.hcBook;
    }
  });

  if (dryRun) return { found: [...byKey.values()], picked };

  try {
    await ReleaseAlert.insertMany(
      picked.map((a) => ({ ...a, userId: uid })),
      { ordered: false }
    );
  } catch (err) {
    if (err.code !== 11000 && !err.writeErrors) throw err; // a duplicate from a parallel check is fine
  }
  return picked.length;
}

// ---------- TV: new seasons ----------

const showInfo = (id) =>
  cached(
    `release-tv:${id}`,
    async () => {
      const s = await tmdbGet(`/tv/${id}`);
      return {
        name: s.name,
        posterUrl: tmdbImage(s.poster_path, 'w342'),
        seasons: (s.seasons ?? [])
          .filter((x) => x.season_number > 0)
          .map((x) => ({ n: x.season_number, airDate: x.air_date, posterUrl: tmdbImage(x.poster_path, 'w342') })),
      };
    },
    12 * HOUR
  );

async function newSeasons(uid, library) {
  const shows = library
    .filter((c) => c.mediaType === 'tv' && c.status !== 'want' && /^\d+$/.test(c.externalId))
    .slice(0, MAX_SHOWS);
  if (!shows.length) return [];

  // Seasons you've already logged episodes from, so a season you're on doesn't get an "out now"
  const logged = await EpisodeLog.aggregate([
    { $match: { userId: uid, completionId: { $in: shows.map((s) => String(s._id)) } } },
    { $group: { _id: { c: '$completionId', s: '$seasonNumber' } } },
  ]);
  const started = new Set(logged.map((l) => `${l._id.c}:${l._id.s}`));

  const out = [];
  await mapLimit(shows, 4, async (show) => {
    const info = await showInfo(show.externalId).catch(() => null);
    if (!info) return;
    for (const season of info.seasons) {
      if (season.n === 1) continue; // a show's first season isn't a "new season"
      const phase = phaseOf(season.airDate);
      if (!phase) continue;
      if (phase === 'out' && started.has(`${show._id}:${season.n}`)) continue;
      out.push({
        key: `season:${show.externalId}:${season.n}:${phase}`,
        kind: 'season',
        phase,
        reason: 'library',
        mediaType: 'tv',
        externalId: show.externalId,
        title: info.name,
        detail: `Season ${season.n}`,
        posterUrl: season.posterUrl ?? info.posterUrl,
        releaseOn: season.airDate,
      });
    }
  });
  return out;
}

// ---------- Books: new ones from authors you read ----------

const authorUpcoming = (name) =>
  cached(
    `release-author:${name.toLowerCase()}`,
    async () => {
      const data = await hcQuery(
        `query ($name: String!, $from: date!, $to: date!) {
          authors(where: { name: { _eq: $name } }, order_by: { books_count: desc }, limit: 1) {
            name
            contributions(
              where: {
                contributable_type: { _eq: "Book" }
                book: { release_date: { _gte: $from, _lte: $to }, compilation: { _eq: false } }
              }
              limit: 40
            ) {
              contribution
              book {
                id slug title release_date users_count
                image { url }
                contributions { author { name } }
                default_physical_edition { isbn_13 }
                default_ebook_edition { isbn_13 }
              }
            }
          }
        }`,
        { name, from: daysFromNow(-RECENT_DAYS), to: daysFromNow(AHEAD_DAYS) }
      );
      const author = data.authors?.[0];
      if (!author) return [];

      // One per title: the edition most people follow, by the author (not a narrator or translator)
      const best = new Map();
      for (const c of author.contributions ?? []) {
        const b = c.book;
        if (c.contribution && c.contribution !== 'Author') continue;
        if (!b || (b.users_count ?? 0) < MIN_BOOK_READERS || NOT_A_NEW_BOOK.test(b.title)) continue;
        if (PLACEHOLDER.test(b.title.trim())) continue;
        const key = normalTitle(b.title);
        if (!best.has(key) || best.get(key).users_count < b.users_count) best.set(key, b);
      }
      return [...best.values()];
    },
    DAY
  );

async function authorBooks(library, ownedTitles) {
  // The authors you've read most, most recent first among ties
  const counts = new Map();
  for (const c of library) {
    if (c.mediaType !== 'book' || c.status === 'want' || !c.creator) continue;
    counts.set(c.creator, (counts.get(c.creator) ?? 0) + 1);
  }
  const authors = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_AUTHORS).map(([name]) => name);

  const out = [];
  await mapLimit(authors, 3, async (name) => {
    const books = await authorUpcoming(name).catch(() => []);
    for (const b of books) {
      const phase = phaseOf(b.release_date);
      if (!phase || ownedTitles.has(normalTitle(b.title))) continue;
      out.push({
        key: `book:hc:${b.id}:${phase}`,
        kind: 'book',
        phase,
        reason: 'author',
        mediaType: 'book',
        externalId: null,
        url: b.slug ? `https://hardcover.app/books/${b.slug}` : null,
        title: b.title,
        detail: name,
        posterUrl: httpsUrl(b.image?.url) ?? null,
        releaseOn: b.release_date,
        hcBook: b, // to find it in Google Books, if it gets picked
      });
    }
  });
  return out;
}

// ---------- Games: new ones in series you play ----------

const rawg = (path) => rawgGet(path, { page_size: 40 });

const seriesOf = (id) =>
  cached(
    `release-series:${id}`,
    async () =>
      ((await rawg(`/games/${id}/game-series`)).results ?? []).map((g) => ({
        id: String(g.id),
        name: g.name,
        released: g.released,
        tba: g.tba,
        added: g.added ?? 0,
        posterUrl: g.background_image ?? null,
      })),
    DAY
  );

async function seriesGames(library, owned) {
  const played = library
    .filter((c) => c.mediaType === 'game' && c.status !== 'want' && /^\d+$/.test(c.externalId))
    .slice(0, MAX_SERIES);

  const out = [];
  await mapLimit(played, 3, async (game) => {
    const series = await seriesOf(game.externalId).catch(() => []);
    for (const g of series) {
      if (owned.has(`game:${g.id}`)) continue;
      // Announced with no date yet: news, if enough people are following it
      const phase = g.tba ? (g.added >= MIN_TBA_FOLLOWERS ? 'upcoming' : null) : phaseOf(g.released);
      if (!phase || g.added < MIN_GAME_FOLLOWERS) continue;
      out.push({
        key: `game:${g.id}:${phase}`,
        kind: 'game',
        phase,
        reason: 'series',
        mediaType: 'game',
        externalId: g.id,
        title: g.name,
        detail: game.title,
        posterUrl: g.posterUrl,
        releaseOn: g.tba ? null : g.released,
      });
    }
  });
  return out;
}

// ---------- Your want list coming out ----------

async function wantedGames(library) {
  const wants = library.filter((c) => c.mediaType === 'game' && c.status === 'want' && /^\d+$/.test(c.externalId)).slice(0, MAX_WANTS);
  const out = [];
  await mapLimit(wants, 3, async (c) => {
    const g = await rawgGame(c.externalId).catch(() => null);
    const phase = g && !g.tba ? phaseOf(g.released) : null;
    if (!phase) return;
    out.push({
      key: `game:${c.externalId}:${phase}`,
      kind: 'game',
      phase,
      reason: 'library',
      mediaType: 'game',
      externalId: c.externalId,
      title: g.name ?? c.title,
      detail: '',
      posterUrl: g.background_image ?? null,
      releaseOn: g.released,
    });
  });
  return out;
}

const volumeDate = (id) =>
  cached(
    `release-volume:${id}`,
    async () => {
      const v = await getVolume(id);
      return { date: v.volumeInfo?.publishedDate ?? null, posterUrl: httpsUrl(v.volumeInfo?.imageLinks?.thumbnail) ?? null };
    },
    DAY
  );

async function wantedBooks(library) {
  // Google Books ids only: Open Library ones have no reliable release dates
  const wants = library
    .filter((c) => c.mediaType === 'book' && c.status === 'want' && !c.externalId.startsWith('/'))
    .slice(0, MAX_WANTS);
  const out = [];
  await mapLimit(wants, 3, async (c) => {
    const v = await volumeDate(c.externalId).catch(() => null);
    const phase = phaseOf(v?.date);
    if (!phase) return;
    out.push({
      key: `book:${c.externalId}:${phase}`,
      kind: 'book',
      phase,
      reason: 'library',
      mediaType: 'book',
      externalId: c.externalId,
      title: c.title,
      detail: c.creator ?? '',
      posterUrl: v.posterUrl,
      releaseOn: v.date,
    });
  });
  return out;
}

const movieRelease = (id) =>
  cached(
    `release-movie:${id}`,
    async () => {
      const m = await tmdbGet(`/movie/${id}`);
      return {
        title: m.title,
        releaseDate: m.release_date ?? null,
        posterUrl: tmdbImage(m.poster_path, 'w342'),
      };
    },
    12 * HOUR
  );

async function wantedMovies(library) {
  const wants = library
    .filter((c) => c.mediaType === 'movie' && c.status === 'want' && /^\d+$/.test(c.externalId))
    .slice(0, MAX_WANTS);
  const out = [];
  await mapLimit(wants, 4, async (c) => {
    const m = await movieRelease(c.externalId).catch(() => null);
    const phase = phaseOf(m?.releaseDate);
    if (!phase) return;
    out.push({
      key: `movie:${c.externalId}:${phase}`,
      kind: 'movie',
      phase,
      reason: 'library',
      mediaType: 'movie',
      externalId: c.externalId,
      title: m.title ?? c.title,
      detail: '',
      posterUrl: m.posterUrl ?? c.posterUrl ?? null,
      releaseOn: m.releaseDate,
    });
  });
  return out;
}

async function buildUpcoming(uid) {
  const on = alertSettings(await User.findOne({ uid }, { releaseAlerts: 1 }).lean());
  const library = await Completion.find(
    { userId: uid, status: { $in: ['want', 'current', 'done'] }, externalId: { $type: 'string' } },
    { mediaType: 1, externalId: 1, status: 1, title: 1, creator: 1, posterUrl: 1, updatedAt: 1 }
  )
    .sort({ updatedAt: -1 })
    .lean();

  const owned = new Set(
    (await Completion.find({ userId: uid, externalId: { $type: 'string' } }, { mediaType: 1, externalId: 1 }).lean()).map(
      (c) => `${c.mediaType}:${c.externalId}`
    )
  );
  const ownedBookTitles = new Set(
    (await Completion.find({ userId: uid, mediaType: 'book' }, { title: 1 }).lean()).map((c) => normalTitle(c.title))
  );

  const settle = (p) => p.catch((err) => (console.error('Release lookup failed:', err.message), []));
  const found = (
    await Promise.all([
      on.seasons ? settle(newSeasons(uid, library)) : [],
      on.authors ? settle(authorBooks(library, ownedBookTitles)) : [],
      on.series ? settle(seriesGames(library, owned)) : [],
      on.wants ? settle(wantedMovies(library)) : [],
      on.wants ? settle(wantedGames(library)) : [],
      on.wants ? settle(wantedBooks(library)) : [],
    ])
  ).flat();

  const byKey = new Map(found.map((a) => [a.key, a]));
  const items = [...byKey.values()];

  items.sort((a, b) => {
    if (a.phase !== b.phase) return a.phase === 'out' ? -1 : 1;
    if (a.phase === 'out') return String(b.releaseOn ?? '').localeCompare(String(a.releaseOn ?? ''));
    if (a.releaseOn && b.releaseOn) return a.releaseOn.localeCompare(b.releaseOn);
    if (a.releaseOn) return -1;
    if (b.releaseOn) return 1;
    return a.title.localeCompare(b.title);
  });

  await mapLimit(items.slice(0, 40), 3, async (a) => {
    if (a.hcBook) {
      const match = await toGoogle(a.hcBook).catch(() => null);
      if (match?.externalId) {
        a.externalId = match.externalId;
        a.posterUrl = a.posterUrl ?? match.posterUrl ?? null;
      }
      delete a.hcBook;
    }
  });

  return {
    items: items.map(({ hcBook: _, ...rest }) => rest),
    settings: on,
  };
}

export function upcomingReleases(uid, { refresh = false } = {}) {
  const key = `upcoming:${uid}`;
  if (refresh) forget(key);
  return cached(key, () => buildUpcoming(uid), 30 * 60 * 1000);
}
