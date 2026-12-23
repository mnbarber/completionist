import { Router } from 'express';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { tmdbGet } from '../lib/tmdb.js';
import { toYear, tmdbImage } from '../lib/media.js';
import { cached } from '../lib/cache.js';
import { outsideScores } from '../lib/omdb.js';
import { rememberLink } from '../lib/collections.js';
import { getVolume, httpsUrl, stripHtml } from '../lib/googleBooks.js';
import { ID_FORMAT, OPEN_LIBRARY_ID, toExternalId } from '../lib/ids.js';
import { animeSeasons, onAniList } from '../lib/anilist.js';
import { looksLikeAnime } from '../lib/anime.js';

const router = Router();
router.use(authUnless(readsArePublic));

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}

const plural = (word, count) => (count === 1 ? word : `${word}s`);
const credit = (word, names) => (names.length ? [{ label: plural(word, names.length), names }] : []);
const fact = (label, value) => (value ? [{ label, value: String(value) }] : []);

const prettyDate = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : '';

const topCast = (cast) =>
  (cast ?? []).slice(0, 8).map((c) => ({
    id: c.id, // TMDB person id, for their page
    name: c.name,
    role: c.character || null,
    photoUrl: tmdbImage(c.profile_path, 'w185'),
  }));

async function openLibraryBook(id) {
    const searchUrl = new URL('https://openlibrary.org/search.json');
    searchUrl.searchParams.set('q', `key:"/works/${id}"`);
    searchUrl.searchParams.set('fields', 'key,author_name,first_publish_year,number_of_pages_median');
    searchUrl.searchParams.set('limit', '1');

    // The work has the description and subjects; the search result has author names and pages
    const [work, search] = await Promise.all([
      getJson(`https://openlibrary.org/works/${id}.json`),
      getJson(searchUrl).catch(() => null),
    ]);

    const doc = search?.docs?.[0];
    const raw =
      typeof work.description === 'string' ? work.description : (work.description?.value ?? '');
    const cover = (work.covers ?? []).find((c) => c > 0);

    return {
      title: work.title,
      year: doc?.first_publish_year ?? null,
      tagline: null,
      posterUrl: cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg` : null,
      // Descriptions often end with a dashed line and source notes, so keep the part before it
      description: raw.split(/\r?\n-{5,}/)[0].trim(),
      // Subjects can be messy, so drop very long ones and machine tags like "nyt:fiction"
      genres: (work.subjects ?? []).filter((s) => s.length <= 40 && !s.includes(':')).slice(0, 8),
      credits: credit('Author', (doc?.author_name ?? []).slice(0, 4)),
      cast: [],
      facts: [
        ...fact('Pages', doc?.number_of_pages_median),
        ...fact('First published', doc?.first_publish_year),
      ],
    };
}

async function googleBook(id) {
  const volume = await getVolume(id);
  const info = volume.volumeInfo ?? {};
  const images = info.imageLinks ?? {};

  // Categories look like "Fiction / Science Fiction / General", so split and tidy them
  const genres = [...new Set((info.categories ?? []).flatMap((c) => c.split(' / ')))]
    .filter((c) => c !== 'General')
    .slice(0, 8);

  return {
    title: info.title,
    year: toYear(info.publishedDate),
    tagline: info.subtitle || null,
    posterUrl: httpsUrl(images.large ?? images.medium ?? images.thumbnail ?? images.smallThumbnail),
    description: stripHtml(info.description ?? ''),
    genres,
    credits: credit('Author', (info.authors ?? []).slice(0, 4)),
    cast: [],
    facts: [
      ...fact('Pages', info.pageCount),
      ...fact('Published', info.publishedDate),
      ...fact('Publisher', info.publisher),
      ...fact(
        'Average rating',
        info.averageRating ? `${info.averageRating} / 5 (${info.ratingsCount} ratings)` : ''
      ),
    ],
  };
}

// Each provider turns one API's response into the same shape
const providers = {
  async movie(id) {
    const m = await tmdbGet(`/movie/${id}?append_to_response=credits`);
    const directors = m.credits.crew.filter((p) => p.job === 'Director').map((p) => p.name);
    const scores = await outsideScores(m.imdb_id, m.title);
    const collection = m.belongs_to_collection;
    rememberLink(String(m.id), collection?.id ?? null);
    return {
      scores,
      // "Part of the Harry Potter Collection", when TMDB groups it with other films
      collection: collection ? { id: String(collection.id), name: collection.name } : null,
      title: m.title,
      year: toYear(m.release_date),
      tagline: m.tagline || null,
      posterUrl: tmdbImage(m.poster_path, 'w500'),
      description: m.overview || '',
      genres: (m.genres ?? []).map((g) => g.name),
      credits: credit('Director', directors),
      cast: topCast(m.credits.cast),
      facts: [
        ...fact('Released', prettyDate(m.release_date)),
        ...fact('Runtime', m.runtime ? `${m.runtime} min` : ''),
      ],
    };
  },

  async tv(id) {
    const s = await tmdbGet(`/tv/${id}?append_to_response=credits,external_ids`);
    const creators = (s.created_by ?? []).map((p) => p.name);
    const scores = await outsideScores(s.external_ids?.imdb_id, s.name);
    return {
      scores,
      title: s.name,
      year: toYear(s.first_air_date),
      tagline: s.tagline || null,
      posterUrl: tmdbImage(s.poster_path, 'w500'),
      description: s.overview || '',
      genres: (s.genres ?? []).map((g) => g.name),
      credits: credit('Creator', creators),
      cast: topCast(s.credits.cast),
      facts: [
        ...fact('First aired', prettyDate(s.first_air_date)),
        ...fact('Seasons', s.number_of_seasons),
        ...fact('Episodes', s.number_of_episodes),
        ...fact('Status', s.status),
        ...fact('Network', s.networks?.[0]?.name),
      ],
      anime: onAniList('tv', s.id) || looksLikeAnime(s),
      // For marking a whole season watched from the show's page. Specials (season 0) go last.
      seasons: (s.seasons ?? [])
        .filter((x) => x.episode_count > 0)
        .sort((a, b) => (a.season_number || Infinity) - (b.season_number || Infinity))
        .map((x) => ({
          seasonNumber: x.season_number,
          name: x.name,
          episodeCount: x.episode_count,
          year: toYear(x.air_date),
          posterUrl: tmdbImage(x.poster_path, 'w185'),
        })),
    };
  },

    // Books you saved earlier use Open Library ids; new ones use Google Books ids
  book: (id) => (OPEN_LIBRARY_ID.test(id) ? openLibraryBook(id) : googleBook(id)),

  async game(id) {
    const url = new URL(`https://api.rawg.io/api/games/${id}`);
    url.searchParams.set('key', process.env.RAWG_KEY);
    const g = await getJson(url);

    return {
      title: g.name,
      year: toYear(g.released),
      tagline: null,
      posterUrl: g.background_image ?? null,
      description: (g.description_raw ?? '').trim(),
      genres: (g.genres ?? []).map((x) => x.name),
      credits: [
        ...credit('Developer', (g.developers ?? []).map((x) => x.name)),
        ...credit('Publisher', (g.publishers ?? []).map((x) => x.name).slice(0, 3)),
      ],
      cast: [],
      facts: [
        ...fact('Released', prettyDate(g.released)),
        ...fact('Platforms', (g.platforms ?? []).map((p) => p.platform.name).slice(0, 6).join(', ')),
        ...fact('Average playtime', g.playtime ? `${g.playtime} hours` : ''),
        ...fact('Metacritic', g.metacritic),
      ],
    };
  },
};

// GET /api/details/movie/603
router.get('/:type/:id', async (req, res) => {
  const { type, id } = req.params;

  if (!Object.hasOwn(providers, type) || !ID_FORMAT[type].test(id)) {
    return res.status(400).json({ error: 'Unknown item' });
  }

  try {
    const details = await cached(`details:${type}:${id}`, () => providers[type](id));
    // Anime split into its seasons as AniList has them, when the ID map knows how. Extra:
    // any trouble just leaves TMDB's seasons.
    const seasons =
      details.anime && details.seasons?.length
        ? await animeSeasons(id, details.seasons).catch((err) => {
            console.error(`Anime seasons (${id}) failed:`, err.message);
            return null;
          })
        : null;
    res.json({
      mediaType: type,
      externalId: toExternalId(type, id),
      ...details,
      ...(seasons ? { seasons } : {}),
    });
  } catch (err) {
    console.error(`Details (${type}/${id}) failed:`, err.message);
    res.status(502).json({ error: 'Could not load details' });
  }
});

export default router;