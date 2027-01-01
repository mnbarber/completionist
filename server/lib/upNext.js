import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import { tmdbGet, isAired } from './tmdb.js';
import { tmdbImage } from './media.js';
import { cached, HOUR } from './cache.js';
import { mapLimit } from './async.js';

const MAX_SHOWS = 20;
const TTL = 6 * HOUR;

const showSeasons = (id) =>
  cached(
    `upnext-show:${id}`,
    async () => {
      const s = await tmdbGet(`/tv/${id}`);
      return (s.seasons ?? [])
        .filter((x) => x.season_number > 0 && x.episode_count > 0)
        .map((x) => x.season_number)
        .sort((a, b) => a - b);
    },
    TTL
  );

const seasonEpisodes = (id, seasonNumber) =>
  cached(
    `upnext-season:${id}:${seasonNumber}`,
    async () => {
      const data = await tmdbGet(`/tv/${id}/season/${seasonNumber}`);
      return (data.episodes ?? []).map((e) => ({
        episodeNumber: e.episode_number,
        name: e.name || `Episode ${e.episode_number}`,
        airDate: e.air_date ?? null,
        runtime: e.runtime ?? null,
        stillUrl: tmdbImage(e.still_path, 'w300'),
      }));
    },
    TTL
  );

export function findNextEpisode(seasons, watchedSet, today) {
  let maxSeason = 0;
  let maxEp = 0;
  for (const key of watchedSet) {
    const [s, e] = key.split(':').map(Number);
    if (s > maxSeason || (s === maxSeason && e > maxEp)) {
      maxSeason = s;
      maxEp = e;
    }
  }

  const airedIn = (eps) =>
    eps.filter((e) => (today ? Boolean(e.airDate) && e.airDate <= today : isAired(e.airDate)));

  const describe = (season, ep, aired) => {
    const watched = aired.filter((e) => watchedSet.has(`${season.seasonNumber}:${e.episodeNumber}`)).length;
    return {
      seasonNumber: season.seasonNumber,
      episodeNumber: ep.episodeNumber,
      episodeName: ep.name,
      airDate: ep.airDate,
      runtime: ep.runtime,
      stillUrl: ep.stillUrl,
      seasonWatched: watched,
      seasonTotal: aired.length,
      remainingInSeason: aired.length - watched,
    };
  };

  let fallback = null;
  for (const season of seasons) {
    const aired = airedIn(season.episodes);
    for (const ep of aired) {
      if (watchedSet.has(`${season.seasonNumber}:${ep.episodeNumber}`)) continue;
      const afterLatest =
        season.seasonNumber > maxSeason ||
        (season.seasonNumber === maxSeason && ep.episodeNumber > maxEp);
      if (afterLatest) return describe(season, ep, aired);
      if (!fallback) fallback = describe(season, ep, aired);
    }
  }
  return fallback;
}

async function nextForShow(uid, show) {
  const logs = await EpisodeLog.find(
    { userId: uid, completionId: String(show._id), seasonNumber: { $gt: 0 } },
    { seasonNumber: 1, episodeNumber: 1 }
  ).lean();

  const watched = new Set(logs.map((l) => `${l.seasonNumber}:${l.episodeNumber}`));
  const numbers = await showSeasons(show.externalId).catch(() => []);
  if (!numbers.length) return null;

  const seasons = (
    await mapLimit(numbers, 4, async (n) => {
      const episodes = await seasonEpisodes(show.externalId, n).catch(() => null);
      return episodes ? { seasonNumber: n, episodes } : null;
    })
  ).filter(Boolean);

  const next = findNextEpisode(seasons, watched);
  if (!next) return null;

  return {
    completionId: String(show._id),
    externalId: show.externalId,
    title: show.title,
    anime: Boolean(show.anime),
    posterUrl: show.posterUrl ?? null,
    ...next,
  };
}

export async function upNextFor(uid, { completionId } = {}) {
  const filter = {
    userId: uid,
    mediaType: 'tv',
    status: 'current',
    externalId: { $regex: /^\d+$/ },
    ...(completionId ? { _id: completionId } : {}),
  };

  const shows = await Completion.find(filter, {
    title: 1,
    externalId: 1,
    posterUrl: 1,
    anime: 1,
    updatedAt: 1,
  }).lean();
  if (!shows.length) return [];

  const lastWatched = await EpisodeLog.aggregate([
    { $match: { userId: uid, completionId: { $in: shows.map((s) => String(s._id)) } } },
    { $group: { _id: '$completionId', last: { $max: '$watchedAt' } } },
  ]);
  const lastByShow = new Map(lastWatched.map((r) => [r._id, r.last?.getTime() ?? 0]));

  shows.sort((a, b) => {
    const ta = lastByShow.get(String(a._id)) || new Date(a.updatedAt).getTime();
    const tb = lastByShow.get(String(b._id)) || new Date(b.updatedAt).getTime();
    return tb - ta;
  });

  const results = await mapLimit(shows.slice(0, MAX_SHOWS), 5, (show) =>
    nextForShow(uid, show).catch(() => null)
  );
  return results.filter(Boolean);
}
