export const toYear = (value) => (value ? Number(String(value).slice(0, 4)) || null : null);
const tmdbPoster = (path) => (path ? `https://image.tmdb.org/t/p/w185${path}` : null);
export const tmdbImage = (path, size) =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

export const mapMovie = (m) => ({
  externalId: String(m.id),
  title: m.title,
  year: toYear(m.release_date),
  posterUrl: tmdbPoster(m.poster_path),
  creator: null,
});

export const mapTv = (s) => ({
  externalId: String(s.id),
  title: s.name,
  year: toYear(s.first_air_date),
  posterUrl: tmdbPoster(s.poster_path),
  creator: null,
});

export const mapBook = (b) => ({
  externalId: b.key,
  title: b.title,
  year: b.first_publish_year ?? null,
  posterUrl: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg` : null,
  creator: b.author_name?.[0] ?? null,
});

export const mapGame = (g) => ({
  externalId: String(g.id),
  title: g.name,
  year: toYear(g.released),
  posterUrl: g.background_image ?? null,
  creator: null,
});