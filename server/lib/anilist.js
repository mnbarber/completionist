import { tmdbGet } from './tmdb.js';
import { cached, HOUR } from './cache.js';
import { mapLimit } from './async.js';
import { mapMovie, mapTv } from './media.js';
import { looksLikeAnime } from './anime.js';

// The anime charts in Browse come from AniList, which tracks anime far better than TMDB does.
// Libraries are keyed by TMDB ids, so each AniList entry is matched to its TMDB show or film,
// and that's what gets logged. AniList's public API needs no key; it allows 30 requests a
// minute at the moment, and since charts are the same for everyone they're cached for an hour.
const ANILIST = 'https://graphql.anilist.co';
const DAY = 24 * HOUR;

// A community-kept file that maps AniList ids (among others) to TMDB ones, updated daily
const ID_MAP_URL = 'https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json';

export const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

// AniList's seasons: winter is January to March, and so on
export function currentSeason(now = new Date()) {
  return { season: SEASONS[Math.floor(now.getUTCMonth() / 3)], year: now.getUTCFullYear() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// AniList also limits bursts, so requests go out one at a time, a little apart
let queue = Promise.resolve();
function inTurn(fn) {
  const turn = queue.then(fn);
  queue = turn.catch(() => {}).then(() => sleep(400));
  return turn;
}

async function send(query, variables) {
  const response = await fetch(ANILIST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const err = new Error(`AniList returned ${response.status}`);
    err.status = response.status;
    err.retryAfter = Number(response.headers.get('retry-after')) || null;
    throw err;
  }
  const body = await response.json();
  if (body.errors?.length) throw new Error(`AniList: ${body.errors[0].message}`);
  return body.data;
}

// Told to slow down (429), or a hiccup on AniList's side (5xx, timeout, network): wait and try
// again, twice at most. Someone is watching a spinner, so a wait is capped at 20 seconds.
async function anilist(query, variables) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await inTurn(() => send(query, variables));
    } catch (err) {
      const busy = err.status === 429;
      // TimeoutError: no answer in 15s. TypeError: fetch couldn't connect.
      const flaky = err.status ? err.status >= 500 : err.name === 'TimeoutError' || err.name === 'TypeError';
      if (attempt >= 2 || !(busy || flaky)) throw err;
      const wait = Math.min(20, err.retryAfter ?? (busy ? 5 : 1.5) * (attempt + 1));
      console.warn(`${err.message}; trying again in ${wait}s`);
      await sleep(wait * 1000);
    }
  }
}

// ---- AniList id -> TMDB id ----

let idMap = null;
let idMapAt = 0;
let idMapLoad = null;
let onAniListIds = null;
let partsByShow = new Map();
let aniListByTmdb = new Map();
const SHOW_TYPES = new Set(['TV', 'TV_SHORT', 'ONA']);

// Whether AniList lists this TMDB show or film, which counts it as anime even when it isn't
// Japanese (Chinese animation, say). Null until the map has been loaded: this never waits for it.
export function onAniList(mediaType, externalId) {
  return onAniListIds ? onAniListIds.has(`${mediaType}:${externalId}`) : null;
}

function loadIdMap() {
  idMapLoad ??= (async () => {
    const response = await fetch(ID_MAP_URL, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`ID map returned ${response.status}`);
    const map = new Map();
    const parts = new Map();
    for (const row of await response.json()) {
      const tmdb = row.anilist_id && row.themoviedb_id;
      if (!tmdb) continue;
      const first = (v) => (Array.isArray(v) ? v[0] : v) ?? null;
      map.set(row.anilist_id, { tv: first(tmdb.tv), movie: first(tmdb.movie) });

      // Where each AniList season sits in TMDB's numbering, for splitting a show into them
      const season = row.season?.tmdb;
      if (SHOW_TYPES.has(row.type) && first(tmdb.tv) && Number.isInteger(season) && season > 0) {
        const tv = first(tmdb.tv);
        if (!parts.has(tv)) parts.set(tv, []);
        parts.get(tv).push({ anilistId: row.anilist_id, season, offset: row.episode_offset?.tmdb ?? 0 });
      }
    }
    idMap = map;
    partsByShow = parts;
    aniListByTmdb = new Map();
    for (const [anilistId, v] of map) {
      for (const key of [v.tv && `tv:${v.tv}`, v.movie && `movie:${v.movie}`].filter(Boolean)) {
        if (!aniListByTmdb.has(key)) aniListByTmdb.set(key, []);
        aniListByTmdb.get(key).push(anilistId);
      }
    }
    idMapAt = Date.now();
    onAniListIds = new Set([...map.values()].flatMap((v) => [v.tv && `tv:${v.tv}`, v.movie && `movie:${v.movie}`].filter(Boolean)));
  })()
    .catch((err) => {
      console.error('AniList ID map failed:', err.message);
      if (idMap) idMapAt = Date.now() - DAY + HOUR; // keep the old copy; try again in an hour
      else throw err;
    })
    .finally(() => (idMapLoad = null));
  return idMapLoad;
}

// The day-old copy is served while a fresh one downloads in the background
async function tmdbIds() {
  if (!idMap) await loadIdMap();
  else if (Date.now() - idMapAt > DAY) loadIdMap().catch(() => {});
  return idMap;
}

const pick = (ids, format) => {
  if (!ids) return null;
  if (format === 'MOVIE' && ids.movie) return { mediaType: 'movie', id: ids.movie };
  if (ids.tv) return { mediaType: 'tv', id: ids.tv };
  return ids.movie ? { mediaType: 'movie', id: ids.movie } : null;
};

// "Sakamoto Days Season 2" -> "Sakamoto Days", for finding the show TMDB files it under
const SEASON_SUFFIX =
  /\s*[:\-–]?\s*(season\s*\d+|\d+(st|nd|rd|th)\s+season|(the\s+)?final\s+season|part\s*\d+|cour\s*\d+|\d+(st|nd|rd|th)\s+stage)\b.*$/i;
const baseTitle = (t) => t?.replace(SEASON_SUFFIX, '').replace(SEASON_SUFFIX, '').trim() || null;
const norm = (t) => (t ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// For new entries the map hasn't caught up with: a sequel is the same TMDB show as the season
// before it, and failing that, TMDB's search, taking only an exact title match that is anime.
async function fallbackMatch(media, ids) {
  if (media.format !== 'MOVIE') {
    const prequels = (m) => m?.relations?.edges.filter((e) => e.relationType === 'PREQUEL').map((e) => e.node) ?? [];
    for (const before of prequels(media)) {
      const found = pick(ids.get(before.id), before.format) ?? prequels(before).map((p) => pick(ids.get(p.id))).find(Boolean);
      if (found?.mediaType === 'tv') return found;
    }
  }

  const mediaType = media.format === 'MOVIE' ? 'movie' : 'tv';
  const { english, romaji, native } = media.title;
  const names = new Set([english, romaji, native, baseTitle(english), baseTitle(romaji), baseTitle(native)].filter(Boolean).map(norm));
  const queries = [...new Set([baseTitle(english), baseTitle(romaji)].filter(Boolean))];

  return cached(
    `anilist:search:${media.id}`,
    async () => {
      for (const q of queries) {
        const { results } = await tmdbGet(`/search/${mediaType}?query=${encodeURIComponent(q)}`);
        const hit = results.find(
          (r) => looksLikeAnime(r) && [r.name, r.title, r.original_name, r.original_title].some((t) => t && names.has(norm(t)))
        );
        if (hit) return { mediaType, id: hit.id };
      }
      return null;
    },
    12 * HOUR
  );
}

// The TMDB side's title, year and poster: what a library entry is saved with
const tmdbBasics = ({ mediaType, id }) =>
  cached(
    `tmdb:basics:${mediaType}:${id}`,
    async () => {
      const data = await tmdbGet(`/${mediaType}/${id}`);
      return { ...(mediaType === 'movie' ? mapMovie(data) : mapTv(data)), mediaType };
    },
    7 * DAY
  );

// ---- Charts ----

const MEDIA_FIELDS = `
  id format episodes averageScore popularity genres siteUrl season seasonYear startDate { year }
  title { english romaji native }
  coverImage { large color }
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode airingAt }
  relations { edges { relationType node { id format relations { edges { relationType node { id } } } } } }`;

const CHART_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $formats: [MediaFormat], $season: MediaSeason, $year: Int, $minPopularity: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, isAdult: false, sort: $sort, format_in: $formats, season: $season,
            seasonYear: $year, popularity_greater: $minPopularity) { ${MEDIA_FIELDS} }
    }
  }`;

const SHOW_FORMATS = ['TV', 'TV_SHORT', 'ONA'];

// What AniList says about it, shown on the tile
const details = (m) => ({
  id: m.id,
  title: m.title.english || m.title.romaji,
  cover: m.coverImage?.large ?? null,
  color: m.coverImage?.color ?? null,
  format: m.format,
  episodes: m.episodes ?? null,
  score: m.averageScore ?? null,
  studio: m.studios?.nodes[0]?.name ?? null,
  genres: (m.genres ?? []).slice(0, 3),
  season: m.season && m.seasonYear ? `${m.season[0]}${m.season.slice(1).toLowerCase()} ${m.seasonYear}` : null,
  next: m.nextAiringEpisode ? { episode: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt * 1000 } : null,
  url: m.siteUrl,
});

// One AniList entry as a Browse item. Ones with no TMDB match yet come back with no
// externalId: they can be looked at on AniList but not logged.
async function toItem(media, ids) {
  try {
    const match = pick(ids.get(media.id), media.format) ?? (await fallbackMatch(media, ids));
    if (match) return { ...(await tmdbBasics(match)), anime: details(media) };
  } catch (err) {
    console.error(`AniList match for ${media.id} failed:`, err.message);
  }
  return {
    mediaType: media.format === 'MOVIE' ? 'movie' : 'tv',
    externalId: '',
    title: details(media).title,
    year: media.startDate?.year ?? media.seasonYear ?? null,
    posterUrl: media.coverImage?.large ?? null,
    creator: null,
    anime: details(media),
  };
}

async function chart(variables, { pages = 1, keepUnmatched = false, onePerTitle = false, size = 24 } = {}) {
  // Starts alongside the AniList requests; caught here so a failure waits for the await below
  const ids = tmdbIds();
  ids.catch(() => {});
  const media = [];
  for (let page = 1; page <= pages; page++) {
    const { Page } = await anilist(CHART_QUERY, { perPage: 50, ...variables, page });
    media.push(...Page.media);
    if (!Page.pageInfo.hasNextPage) break;
  }
  await ids;
  let items = await mapLimit(media, 6, async (m) => toItem(m, await ids));
  if (!keepUnmatched) items = items.filter((i) => i.externalId);
  // For all-time charts: one tile per show, so a long-runner's seasons don't fill the list
  if (onePerTitle) {
    const seen = new Set();
    items = items.filter((i) => !i.externalId || (!seen.has(`${i.mediaType}:${i.externalId}`) && seen.add(`${i.mediaType}:${i.externalId}`)));
  }
  return keepUnmatched ? items : items.slice(0, size);
}

// The last good copy of each chart, for when AniList is down or busy
const lastGood = new Map();
async function orLast(key, load) {
  try {
    const items = await load();
    lastGood.set(key, items);
    return items;
  } catch (err) {
    if (lastGood.has(key)) {
      console.error(`AniList ${key} failed, serving the last copy:`, err.message);
      return lastGood.get(key);
    }
    throw err;
  }
}

const listChart = (key, variables, options) => () => orLast(key, () => chart(variables, options));

export const animeLists = {
  trending: listChart('trending', { sort: ['TRENDING_DESC'], formats: [...SHOW_FORMATS, 'MOVIE'], perPage: 30 }),
  top: listChart(
    'top',
    { sort: ['SCORE_DESC'], formats: SHOW_FORMATS, minPopularity: 20000, perPage: 40 },
    { onePerTitle: true }
  ),
  movies: listChart('movies', { sort: ['POPULARITY_DESC'], formats: ['MOVIE'], perPage: 30 }),
  'top-movies': listChart('top-movies', { sort: ['SCORE_DESC'], formats: ['MOVIE'], minPopularity: 10000, perPage: 30 }),
};

// Everything airing in one season, most popular first, as on AniList's season pages
export function seasonChart(season, year) {
  return orLast(`season:${season}:${year}`, () =>
    chart({ sort: ['POPULARITY_DESC'], formats: [...SHOW_FORMATS, 'MOVIE'], season, year }, { pages: 2, keepUnmatched: true })
  );
}

// ---- A show's seasons, as AniList splits them ----

const PARTS_QUERY = `
  query ($ids: [Int]) {
    Page(perPage: 50) {
      media(id_in: $ids, type: ANIME) { id episodes title { english romaji } startDate { year } coverImage { large } }
    }
  }`;

// TMDB often files several anime seasons as one (Frieren's first two are its "Season 1", 38
// episodes). AniList lists them separately, and the ID map says where each starts in TMDB's
// numbering, so this gives them back as AniList has them: a TMDB season plus an episode range.
// tmdbSeasons is TMDB's own list. Returns null when there's nothing better to offer.
export async function animeSeasons(tvId, tmdbSeasons) {
  await Promise.race([tmdbIds(), sleep(8000)]); // first one after a restart: don't wait long
  const found = partsByShow.get(Number(tvId));
  // One entry for the whole show (One Piece, say) is no better than TMDB's seasons
  if (!found || found.length < 2) return null;

  return cached(
    `anilist:parts:${tvId}`,
    async () => {
      const { Page } = await anilist(PARTS_QUERY, { ids: found.map((p) => p.anilistId) });
      const media = new Map(Page.media.map((m) => [m.id, m]));
      const tmdbCount = new Map(tmdbSeasons.map((s) => [s.seasonNumber, s.episodeCount]));

      const parts = found
        .filter((p) => media.has(p.anilistId) && p.offset < (tmdbCount.get(p.season) ?? 0)) // not on TMDB yet
        .sort((a, b) => a.season - b.season || a.offset - b.offset);

      const out = parts.map((p, i) => {
        const m = media.get(p.anilistId);
        const next = parts[i + 1];
        // Ends where AniList says, or else where the next one starts, or else the season's end
        const seasonEnd = tmdbCount.get(p.season);
        const end = Math.min(
          m.episodes ? p.offset + m.episodes : Infinity,
          next?.season === p.season ? next.offset : Infinity,
          seasonEnd
        );
        return {
          seasonNumber: p.season,
          fromEpisode: p.offset + 1,
          toEpisode: end,
          name: m.title.english || m.title.romaji,
          episodeCount: end - p.offset,
          year: m.startDate?.year ?? null,
          posterUrl: m.coverImage?.large ?? null,
        };
      });

      // Overlaps mean the map is muddled for this show: TMDB's seasons are safer
      if (out.some((p, i) => p.episodeCount <= 0 || (i > 0 && out[i - 1].seasonNumber === p.seasonNumber && out[i - 1].toEpisode >= p.fromEpisode))) {
        return null;
      }

      // Episodes of a split season that no AniList entry claims (its map entry points elsewhere,
      // say) get one of their own, so nothing goes missing
      const seasonName = new Map(tmdbSeasons.map((x) => [x.seasonNumber, x.name]));
      const gaps = [];
      for (const n of new Set(out.map((p) => p.seasonNumber))) {
        const inSeason = out.filter((p) => p.seasonNumber === n);
        let next = 1;
        for (const p of [...inSeason, { fromEpisode: tmdbCount.get(n) + 1, toEpisode: tmdbCount.get(n) }]) {
          if (p.fromEpisode > next) {
            const to = p.fromEpisode - 1;
            gaps.push({
              seasonNumber: n,
              fromEpisode: next,
              toEpisode: to,
              name: `${seasonName.get(n) ?? `Season ${n}`}, episodes ${next}–${to}`,
              episodeCount: to - next + 1,
              year: null,
              posterUrl: tmdbSeasons.find((x) => x.seasonNumber === n)?.posterUrl ?? null,
            });
          }
          next = Math.max(next, p.toEpisode + 1);
        }
      }
      out.push(...gaps);

      // TMDB seasons no AniList entry covers (and specials) stay as they are
      const covered = new Set(out.map((p) => p.seasonNumber));
      const rest = tmdbSeasons.filter((s) => !covered.has(s.seasonNumber));
      const all = [...out, ...rest.filter((s) => s.seasonNumber > 0)];
      all.sort((a, b) => a.seasonNumber - b.seasonNumber || (a.fromEpisode ?? 0) - (b.fromEpisode ?? 0));
      return [...all, ...rest.filter((s) => s.seasonNumber === 0)];
    },
    DAY
  );
}

// ---- Adult titles ----

const ADULT_QUERY = `
  query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { id isAdult } } }`;

// Which of these TMDB shows and films AniList marks as adult (hentai). TMDB often doesn't, so
// this keeps them out of suggestions nobody asked for. Returns a set of "tv:123" keys.
export async function adultOnAniList(items) {
  await Promise.race([tmdbIds(), sleep(8000)]);
  if (!idMap) throw new Error('AniList ID map not loaded yet');
  const wanted = new Map();
  for (const i of items) {
    for (const id of aniListByTmdb.get(`${i.mediaType}:${i.externalId}`) ?? []) wanted.set(id, `${i.mediaType}:${i.externalId}`);
  }
  const adult = new Set();
  const ids = [...wanted.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const flags = await cached(`anilist:adult:${batch.join(',')}`, async () => {
      const { Page } = await anilist(ADULT_QUERY, { ids: batch });
      return Page.media.filter((m) => m.isAdult).map((m) => m.id);
    }, 7 * DAY);
    for (const id of flags) adult.add(wanted.get(id));
  }
  return adult;
}
