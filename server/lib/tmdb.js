import { fetchJson } from './http.js';

const BASE = 'https://api.themoviedb.org/3';

export function tmdbGet(path) {
  return fetchJson(BASE + path, {
    headers: {
      Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
      accept: 'application/json',
    },
    label: 'TMDB',
  });
}

// ISO date strings compare correctly as plain strings
export function isAired(airDate) {
  return Boolean(airDate) && airDate <= new Date().toISOString().slice(0, 10);
}