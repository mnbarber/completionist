const BASE = 'https://api.themoviedb.org/3';

export async function tmdbGet(path) {
  const response = await fetch(BASE + path, {
    headers: {
      Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
      accept: 'application/json',
    },
  });
  if (!response.ok) {
    const err = new Error(`TMDB returned ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

// ISO date strings compare correctly as plain strings
export function isAired(airDate) {
  return Boolean(airDate) && airDate <= new Date().toISOString().slice(0, 10);
}