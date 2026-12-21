import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import Watch from '../models/Watch.js';
import PlexPlay from '../models/PlexPlay.js';
import { tmdbGet } from './tmdb.js';
import { mapMovie, mapTv, toYear } from './media.js';
import { addWatches } from './watches.js';
import { cached } from './cache.js';
import { fetchHistory, fetchMetadata, isMyPlay } from './plex.js';
import PlayPrompt from '../models/PlayPrompt.js';

const PAGE = 25;

export const PROMPT_WINDOW = 14 * 24 * 60 * 60 * 1000;

async function queuePrompt(uid, h, result) {
  const playedAt = new Date(h.viewedAt * 1000);
  if (Date.now() - playedAt.getTime() > PROMPT_WINDOW) return;

  const { entry } = result;
  if (result.kind === 'movie') {
    await PlayPrompt.updateOne(
      { userId: uid, watchId: result.watchId },
      {
        $setOnInsert: {
          kind: 'movie',
          completionId: entry.id,
          title: entry.title,
          posterUrl: entry.posterUrl,
          playedAt,
        },
      },
      { upsert: true }
    );
    return;
  }

  await PlayPrompt.updateOne(
    {
      userId: uid,
      kind: 'episode',
      completionId: entry.id,
      seasonNumber: result.season,
      episodeNumber: result.episode,
    },
    {
      $setOnInsert: {
        title: entry.title,
        subtitle: result.subtitle,
        posterUrl: entry.posterUrl,
        playedAt,
      },
    },
    { upsert: true }
  );
}

// The calendar date in your own time zone, so an evening watch isn't filed under tomorrow
const localDate = (seconds, timeZone) =>
  new Date(seconds * 1000).toLocaleDateString('en-CA', { timeZone });

// Older Plex libraries describe ids like "com.plexapp.agents.imdb://tt0111161?lang=en"
function normalizeGuid(guid) {
  const m = /^com\.plexapp\.agents\.(imdb|themoviedb|thetvdb)[^:]*:\/\/([^/?]+)/.exec(guid ?? '');
  if (!m) return guid;
  const name = { imdb: 'imdb', themoviedb: 'tmdb', thetvdb: 'tvdb' }[m[1]];
  return `${name}://${m[2]}`;
}

// Work out the TMDB id for a Plex item: its own TMDB id, else via IMDb or TVDB, else a title search
async function resolveTmdbId(meta, kind) {
  const guids = [...(meta.Guid ?? []).map((g) => g.id), normalizeGuid(meta.guid)].filter(Boolean);

  const tmdb = guids.find((g) => g.startsWith('tmdb://'));
  if (tmdb) return tmdb.slice('tmdb://'.length);

  for (const [prefix, source] of [['imdb://', 'imdb_id'], ['tvdb://', 'tvdb_id']]) {
    const guid = guids.find((g) => g.startsWith(prefix));
    if (!guid) continue;
    const found = await tmdbGet(
      `/find/${encodeURIComponent(guid.slice(prefix.length))}?external_source=${source}`
    );
    const hit = (kind === 'movie' ? found.movie_results : found.tv_results)?.[0];
    if (hit) return String(hit.id);
  }

  const query = new URLSearchParams({ query: meta.title ?? '' });
  if (kind === 'movie' && meta.year) query.set('year', String(meta.year));
  const found = await tmdbGet(`/search/${kind}?${query}`);
  return found.results?.[0] ? String(found.results[0].id) : null;
}

// Remembered for an hour, since a show with 100 episodes asks the same question 100 times
function tmdbIdFor(plex, conn, ratingKey, kind) {
  if (!/^\d+$/.test(String(ratingKey ?? ''))) return null;
  return cached(`plex:${conn.serverId}:${ratingKey}:${kind}`, async () => {
    try {
      const meta = await fetchMetadata(plex, conn.clientId, ratingKey);
      return meta ? await resolveTmdbId(meta, kind) : null;
    } catch (err) {
      // Your friend's server cleans up old media, so "gone" is a normal answer
      if (err.status === 404) return null;
      throw err;
    }
  });
}

async function getOrCreate(uid, mediaType, externalId, status, load) {
  const found = await Completion.findOne({ userId: uid, mediaType, externalId });
  if (found) return { entry: found, created: false };

  const meta = await load();
  try {
    const entry = await Completion.create({
      userId: uid,
      mediaType,
      status,
      title: meta.title,
      year: meta.year ?? undefined,
      creator: meta.creator ?? undefined,
      externalId,
      posterUrl: meta.posterUrl ?? undefined,
    });
    return { entry, created: true };
  } catch (err) {
    // Two requests created it at the same moment: use the one that won
    if (err.code === 11000) {
      return { entry: await Completion.findOne({ userId: uid, mediaType, externalId }), created: false };
    }
    throw err;
  }
}

async function logMovie(uid, tmdbId, date) {
  const { entry, created } = await getOrCreate(uid, 'movie', tmdbId, 'done', async () =>
    mapMovie(await tmdbGet(`/movie/${tmdbId}`))
  );
  // Want to watch, or dropped and then watched all the way through after all
  const was = !created && ['want', 'dropped'].includes(entry.status) ? entry.status : null;
  const wasWant = Boolean(was);

  try {
    if (created || wasWant) {
      if (wasWant) {
        entry.status = 'done';
        entry.droppedOn = undefined;
        await entry.save();
      }
      const [watch] = await addWatches(entry, [{ finishedOn: date, rewatch: false }]);
      return { outcome: 'added', entry, watchId: watch.id };
    }

    // Already finished: add a repeat, unless you already logged this same day
    const dates = (await Watch.find({ completionId: entry.id })).map((w) => w.finishedOn);
    if (dates.includes(date)) return { outcome: 'skipped' };

    const [watch] = await addWatches(entry, [{ finishedOn: date, rewatch: true }]);
    return { outcome: 'added', entry, watchId: watch.id };
  } catch (err) {
    // Undo a half-finished change
    if (created) await Completion.deleteOne({ _id: entry._id });
    if (wasWant) {
      entry.status = was;
      await entry.save();
    }
    throw err;
  }
}

async function logEpisode(uid, tmdbShowId, season, episode, viewedAt) {
  const { entry, created } = await getOrCreate(uid, 'tv', tmdbShowId, 'current', async () =>
    mapTv(await tmdbGet(`/tv/${tmdbShowId}`))
  );

  // Watching something on your want list means you've started it, and watching a dropped
  // show again means you've picked it back up
  if (entry.status === 'want' || entry.status === 'dropped') {
    entry.status = 'current';
    entry.droppedOn = undefined;
    await entry.save();
  }

  const result = await EpisodeLog.updateOne(
    { userId: uid, completionId: entry.id, seasonNumber: season, episodeNumber: episode },
    { $setOnInsert: { watchedAt: new Date(viewedAt * 1000) } },
    { upsert: true }
  );
  if (result.upsertedCount === 0) return { outcome: 'skipped', newShow: created };

  // The episode's name makes the card friendlier, but it's fine to go without it
  let name = '';
  try {
    const data = await seasonOf(tmdbShowId, season);
    name = data?.episodes?.find((e) => e.episode_number === episode)?.name ?? '';
  } catch {
    // optional
  }

  return {
    outcome: 'added',
    newShow: created,
    entry,
    season,
    episode,
    subtitle: `S${season}E${episode}${name ? ` · ${name}` : ''}`,
  };
}

// History rows don't always carry a ratingKey for the show, but they point at it
const keyFrom = (value) => /\/library\/metadata\/(\d+)/.exec(String(value ?? ''))?.[1];
const showKey = (h) => String(h.grandparentRatingKey ?? keyFrom(h.grandparentKey) ?? '');
const movieKey = (h) => String(h.ratingKey ?? keyFrom(h.key) ?? '');

let warnedAboutShape = false;

// The date the episode or movie first aired, as "2026-12-10"
const airDate = (h) => String(h.originallyAvailableAt ?? '').slice(0, 10);

// A 404 from TMDB just means "nothing there", which is worth remembering
const orNull = (promise) =>
  promise.catch((err) => {
    if (err.status === 404) return null;
    throw err;
  });

export const seasonOf = (tmdbId, number) =>
  cached(`tmdb-season:${tmdbId}:${number}`, () => orNull(tmdbGet(`/tv/${tmdbId}/season/${number}`)));

const dayDiff = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86_400_000);

// Find a show on TMDB from what a play tells us: its name, and an episode with a known air date
async function findShowByEpisode(showTitle, season, episode, date) {
  if (!showTitle) return null;

  // Plex sometimes adds a year, like "Doctor Who (2005)"
  const clean = showTitle.replace(/\s*\(\d{4}\)\s*$/, '').trim();
  const search = await cached(`tmdb-search:tv:${clean.toLowerCase()}`, () =>
    tmdbGet(`/search/tv?${new URLSearchParams({ query: clean })}`)
  );

  // Which of the top results actually has this episode?
  const found = [];
  for (const show of (search.results ?? []).slice(0, 5)) {
    const data = await seasonOf(show.id, season);
    const match = data?.episodes?.find((e) => e.episode_number === episode);
    if (match) found.push({ show, airDate: match.air_date });
  }

  // Prefer the one that aired on that exact date, then within a day, then one with the same name
  const exact = found.find((f) => date && f.airDate === date);
  const close = found.find((f) => date && f.airDate && dayDiff(f.airDate, date) <= 1);
  const sameName = found.find((f) => f.show.name.toLowerCase() === clean.toLowerCase());

  const pick = exact ?? close ?? sameName;
  return pick ? String(pick.show.id) : null;
}

async function findMovieByTitle(title, date) {
  if (!title) return null;
  const year = Number(date.slice(0, 4)) || null;

  const search = (withYear) => {
    const params = new URLSearchParams({ query: title, include_adult: 'false' });
    if (withYear && year) params.set('year', String(year));
    return cached(`tmdb-search:movie:${params}`, () => tmdbGet(`/search/movie?${params}`));
  };

  const first = (await search(true)).results?.[0];
  if (first) return String(first.id);

  // Release years can differ by one between sources
  const loose = (await search(false)).results ?? [];
  const near = loose.find((m) => year && Math.abs((toYear(m.release_date) ?? 0) - year) <= 1);
  return near ? String(near.id) : null;
}

async function processPlay(uid, conn, plex, h) {
  const date = airDate(h);

  if (h.type === 'movie') {
    // Ask the server first. If it has cleaned the movie up, search TMDB by title and year.
    const key = movieKey(h);
    let tmdbId = key ? await tmdbIdFor(plex, conn, key, 'movie') : null;
    if (!tmdbId) tmdbId = await findMovieByTitle(h.title, date);
    if (!tmdbId) return { outcome: 'unmatched', reason: 'no TMDB match' };

    const watched = localDate(h.viewedAt, conn.timeZone);
    const moved = await logMovie(uid, tmdbId, watched);
    return { kind: 'movie', ...moved };
  }

  if (h.type === 'episode') {
    // Numbers can arrive as text, so convert them before checking
    const season = Number(h.parentIndex);
    const episode = Number(h.index);
    const valid = Number.isInteger(season) && season >= 0 && Number.isInteger(episode) && episode >= 1;
    if (!valid) return { outcome: 'unmatched', reason: 'unusual episode numbering' };

    // The show's own page on the server may be gone, so we don't depend on it
    const key = showKey(h);
    let tmdbId = key ? await tmdbIdFor(plex, conn, key, 'tv') : null;
    if (!tmdbId) tmdbId = await findShowByEpisode(h.grandparentTitle, season, episode, date);
    if (!tmdbId) return { outcome: 'unmatched', reason: "couldn't confirm which show this is" };

    const result = await logEpisode(uid, tmdbId, season, episode, h.viewedAt);
    return { kind: 'episode', ...result };
  }

  return { outcome: 'skipped' }; // music and anything else
}

// Handles one page of plays. Returns counts, plus where to continue.
export async function syncBatch({ uid, conn, plex, offset, since }) {
  const history = await fetchHistory(plex, conn.clientId, { offset, size: PAGE, since });
  const out = {
    movies: 0, episodes: 0, newShows: 0,
    skipped: 0, earlierUnmatched: 0, failed: 0, unmatched: [],
  };
  let newest = 0;

  const remember = (ledger, label, outcome) =>
    PlexPlay.updateOne(ledger, { $setOnInsert: { title: label, outcome } }, { upsert: true });

  for (const h of history) {
    // Never touch another person's plays, and never record them in the ledger
    if (!isMyPlay(plex, h)) continue;

    const ledger = {
      userId: uid,
      serverId: conn.serverId,
      historyKey: String(h.historyKey ?? `${h.ratingKey}:${h.viewedAt}`),
    };
    const known = await PlexPlay.findOne(ledger).select('outcome');
    if (known) {
      if (known.outcome === 'unmatched') out.earlierUnmatched++;
      else out.skipped++;
      continue;
    }

    const label =
      h.type === 'episode' ? `${h.grandparentTitle} S${h.parentIndex}E${h.index}` : h.title;

    try {
      const result = await processPlay(uid, conn, plex, h);
      if (result.outcome === 'added') {
        if (result.kind === 'movie') out.movies++;
        else out.episodes++;
        if (result.newShow) out.newShows++;

        // Ask about it the next time you open Completionist
        try {
          await queuePrompt(uid, h, result);
        } catch (err) {
          console.error('Could not queue a card:', err.message);
        }
      } else if (result.outcome === 'unmatched') {
        out.unmatched.push(`${label} (${result.reason})`);
      } else {
        out.skipped++;
      }
      await remember(ledger, label, result.outcome);
      newest = Math.max(newest, h.viewedAt ?? 0);
    } catch (err) {
      if (err.status === 404) {
        // The item is gone from Plex or TMDB, so there's nothing to match
        out.unmatched.push(`${label} (no longer on the server or TMDB)`);
        await remember(ledger, label, 'unmatched');
        newest = Math.max(newest, h.viewedAt ?? 0);
      } else {
        // Probably temporary. Leave it for the next sync.
        out.failed++;
        console.error(`Plex sync failed for "${label}":`, err.message);
      }
    }
  }

  if (out.unmatched.length > 0) {
    console.warn(
      `Plex sync: ${out.unmatched.length} unmatched on this page, for example: ${out.unmatched.slice(0, 3).join('; ')}`
    );
  }

  // Only move the bookmark forward when every play in this page was handled
  if (out.failed === 0 && newest > conn.lastViewedAt) conn.lastViewedAt = newest;
  conn.lastSyncAt = new Date();
  await conn.save();

  return { ...out, done: history.length < PAGE, nextOffset: offset + history.length };
}