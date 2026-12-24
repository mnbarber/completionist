import Completion from '../models/Completion.js';
import { tmdbGet } from './tmdb.js';
import { cached, HOUR } from './cache.js';
import { mapLimit } from './async.js';
import { onAniList } from './anilist.js';

// Anime is stored as the shows and films it is (so episodes, Plex, stats and recaps all keep
// working) with an `anime` flag on top, which puts it on its own tab in My stuff and Browse.
//
// TMDB has no anime category. Japanese animation is the usual definition: the Animation genre
// (16), made in Japan or originally in Japanese. Anything AniList lists counts too, so what's
// logged from the anime charts lands on the Anime tab.
const ANIMATION = 16;

export function looksLikeAnime(item) {
  const genres = item.genre_ids ?? item.genres?.map((g) => g.id) ?? [];
  if (!genres.includes(ANIMATION)) return false;
  const countries = item.origin_country ?? item.production_countries?.map((c) => c.iso_3166_1) ?? [];
  return countries.includes('JP') || item.original_language === 'ja';
}

// The same test for a TMDB list or search result, so Browse sorts things the way libraries do.
// Leans on the AniList map only once it's loaded: never waits for it.
export function isAnimeListing(mediaType, item) {
  return looksLikeAnime(item) || onAniList(mediaType, item.id) === true;
}

// Whether one show or film is anime. Cached for a week, since it doesn't change.
// Throws if TMDB can't say, so the caller can leave it to be checked again later.
export function isAnime(mediaType, externalId) {
  if (!['tv', 'movie'].includes(mediaType) || !/^\d+$/.test(String(externalId ?? ''))) {
    return Promise.resolve(false);
  }
  return cached(
    `anime:${mediaType}:${externalId}`,
    async () => onAniList(mediaType, externalId) || looksLikeAnime(await tmdbGet(`/${mediaType}/${externalId}`)),
    7 * 24 * HOUR
  );
}

const unchecked = (extra = {}) => ({ mediaType: { $in: ['tv', 'movie'] }, anime: { $exists: false }, ...extra });

// Checks entries that haven't been yet: older ones from before the flag, and any whose check
// failed when they were added. Returns how many it settled.
export async function flagUnchecked(filter = {}, limit = 500) {
  const entries = await Completion.find(unchecked(filter), { mediaType: 1, externalId: 1 }).limit(limit).lean();
  const updates = [];
  await mapLimit(entries, 6, async (c) => {
    try {
      updates.push({ updateOne: { filter: { _id: c._id }, update: { $set: { anime: await isAnime(c.mediaType, c.externalId) } } } });
    } catch {
      // TMDB didn't answer: try again next time
    }
  });
  if (updates.length) await Completion.bulkWrite(updates, { ordered: false });
  return updates.length;
}

// Someone's own library, before it's sent to them. Waits a few seconds at most; anything
// still unchecked shows under Shows or Movies for now and moves over once it's done.
export async function flagLibrary(uid, waitMs = 4000) {
  const work = flagUnchecked({ userId: uid }).catch((err) => console.error('Anime check failed:', err.message));
  await Promise.race([work, new Promise((r) => setTimeout(r, waitMs))]);
}

// Everyone's, a batch at a time, in the background after the server starts
export async function flagEveryone() {
  let total = 0;
  for (;;) {
    const n = await flagUnchecked({}, 300);
    total += n;
    if (n === 0) break;
  }
  if (total) console.log(`Anime check: flagged ${total} library entries`);
}

// TMDB's "hentai" keyword. TMDB's own adult flag misses much of it; the keyword doesn't.
const HENTAI = 198385;

export function hentaiOnTmdb(mediaType, externalId) {
  return cached(
    `hentai:${mediaType}:${externalId}`,
    async () => {
      const data = await tmdbGet(`/${mediaType}/${externalId}/keywords`);
      return (data.keywords ?? data.results ?? []).some((k) => k.id === HENTAI);
    },
    7 * 24 * HOUR
  );
}
