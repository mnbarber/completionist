import { cached, HOUR } from './cache.js';

// Rotten Tomatoes, IMDb and Metacritic have no free public APIs, so their scores come
// through OMDb (omdbapi.com), looked up by IMDb id. Free keys allow 1,000 lookups a day,
// so scores are kept for a day.

const number = (text) => {
  const n = Number.parseFloat(String(text ?? '').replace(/,/g, ''));
  return Number.isNaN(n) ? null : n;
};

// Their pages are searched by title, since OMDb only gives the IMDb address
function searchUrl(base, param, title) {
  const url = new URL(base);
  url.searchParams.set(param, title);
  return url.toString();
}

export async function outsideScores(imdbId, title) {
  const key = process.env.OMDB_KEY;
  if (!key || !/^tt\d+$/.test(imdbId ?? '')) return null;

  return cached(
    `omdb:${imdbId}`,
    async () => {
      try {
        const url = new URL('https://www.omdbapi.com/');
        url.searchParams.set('apikey', key);
        url.searchParams.set('i', imdbId);
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) return null;
        const data = await response.json();
        if (data.Response === 'False') return null;

        const tomato = number(
          (data.Ratings ?? []).find((r) => r.Source === 'Rotten Tomatoes')?.Value
        );
        const imdb = number(data.imdbRating);
        const meta = number(data.Metascore);

        const scores = {
          rottenTomatoes:
            tomato === null
              ? null
              : {
                  score: tomato,
                  url: searchUrl('https://www.rottentomatoes.com/search', 'search', title),
                },
          imdb:
            imdb === null
              ? null
              : {
                  score: imdb,
                  votes: number(data.imdbVotes),
                  url: `https://www.imdb.com/title/${imdbId}/`,
                },
          metacritic:
            meta === null
              ? null
              : {
                  score: meta,
                  url: `https://www.metacritic.com/search/${encodeURIComponent(title)}/`,
                },
        };
        return scores.rottenTomatoes || scores.imdb || scores.metacritic ? scores : null;
      } catch (err) {
        console.error(`OMDb (${imdbId}) failed:`, err.message);
        return null;
      }
    },
    24 * HOUR
  );
}
