import { Router } from 'express';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { tmdbGet } from '../lib/tmdb.js';
import { toYear, tmdbImage } from '../lib/media.js';
import { cached } from '../lib/cache.js';

const router = Router();
router.use(authUnless(readsArePublic));

// Talk shows and news: mostly "Self" guest spots that would bury the real work
const SKIP_TV_GENRES = new Set([10767, 10763]);

// Playing themselves in interviews, documentaries and archive clips
const SELF = /^(self|himself|herself|themselves|themself)\b|archive footage/i;

// Behind-the-camera jobs worth listing; skips the long tail like "Thanks" or "Producer"
const CREW_JOBS = new Set(['Director', 'Writer', 'Screenplay', 'Creator', 'Novel', 'Story']);

const prettyDate = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : '';

// One entry per title, even when someone played two parts or acted and directed
function mergeCredits(cast, crew, crewFirst) {
  const byKey = new Map();
  const add = (c, role) => {
    if (c.media_type !== 'movie' && c.media_type !== 'tv') return;
    if (c.media_type === 'tv' && (c.genre_ids ?? []).some((g) => SKIP_TV_GENRES.has(g))) return;

    const key = `${c.media_type}:${c.id}`;
    const entry = byKey.get(key) ?? {
      mediaType: c.media_type,
      externalId: String(c.id),
      title: c.title ?? c.name,
      year: toYear(c.release_date ?? c.first_air_date),
      posterUrl: tmdbImage(c.poster_path, 'w342'),
      roles: [],
      episodes: 0,
      score: 0,
    };
    if (role && !entry.roles.includes(role)) entry.roles.push(role);
    entry.episodes = Math.max(entry.episodes, c.episode_count ?? 0);

    // "Best known" leans on how many people rated it, but a one-episode guest
    // spot or an uncredited bit part shouldn't outrank a lead role
    let weight = 1;
    if (c.media_type === 'tv') weight *= Math.min(c.episode_count ?? 1, 10) / 10;
    if (/uncredited/i.test(role ?? '')) weight *= 0.2;
    entry.score = Math.max(entry.score, (c.vote_count ?? 0) * weight);
    byKey.set(key, entry);
  };

  const addCast = () => {
    for (const c of cast ?? []) {
      const role = c.character?.trim() || null;
      if (role && SELF.test(role)) continue;
      add(c, role);
    }
  };
  const addCrew = () => {
    for (const c of crew ?? []) if (CREW_JOBS.has(c.job)) add(c, c.job);
  };

  // A director's page reads "Director / Writer" before any cameo they made
  if (crewFirst) {
    addCrew();
    addCast();
  } else {
    addCast();
    addCrew();
  }

  // Best known first; the page can sort it other ways
  return [...byKey.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ score, roles, ...rest }) => ({ ...rest, role: roles.join(' / ') || null }));
}

export async function loadPerson(id) {
  const p = await tmdbGet(`/person/${id}?append_to_response=combined_credits`);
  return {
    id: p.id,
    name: p.name,
    photoUrl: tmdbImage(p.profile_path, 'h632'),
    bio: (p.biography ?? '').trim(),
    knownFor: p.known_for_department || null,
    born: prettyDate(p.birthday),
    died: prettyDate(p.deathday),
    birthplace: p.place_of_birth || null,
    credits: mergeCredits(
      p.combined_credits?.cast,
      p.combined_credits?.crew,
      p.known_for_department && p.known_for_department !== 'Acting'
    ),
  };
}

// GET /api/person/31: an actor (or director) and everything they've been in
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Unknown person' });

  try {
    res.json(await cached(`person:${id}`, () => loadPerson(id)));
  } catch (err) {
    if (err.status === 404) return res.status(404).json({ error: 'We could not find that person.' });
    console.error(`Person ${id} failed:`, err.message);
    res.status(502).json({ error: 'Could not load that person right now.' });
  }
});

export default router;
