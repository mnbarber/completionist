import { cached, HOUR } from './cache.js';
import { mapLimit } from './async.js';
import { bookByIsbn, bookByTitle } from './googleBooks.js';

const ENDPOINT = 'https://api.hardcover.app/v1/graphql';
const DURATIONS = ['week', 'month', 'three_month', 'one_year', 'all'];

// People paste their key with or without the "Bearer " Hardcover shows in front of it
export const cleanToken = (token) => String(token ?? '').trim().replace(/^Bearer\s+/i, '');

// Asks Hardcover something. Uses the site's own key unless a person's key is given.
// A rejected key comes back as an error with status 401, so callers can ask to reconnect.
export async function hcQuery(query, variables = {}, personalToken) {
  const token = cleanToken(personalToken ?? process.env.HARDCOVER_TOKEN);
  if (!token) throw new Error('HARDCOVER_TOKEN is not set');

  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401 || response.status === 403) {
    const body = await response.json().catch(() => ({}));
    const err = new Error(`Hardcover refused the key (${response.status}${body.error ? `: ${body.error}` : ''})`);
    err.status = 401;
    // A key that works but isn't allowed to read someone's shelves
    if (body.error === 'insufficient_scope') err.scope = true;
    throw err;
  }
  if (!response.ok) throw new Error(`Hardcover returned ${response.status}`);

  const body = await response.json();
  // Expired or made-up keys come back as a 200 with a JWT error inside
  const message = body.errors?.[0]?.message ?? body.error;
  if (message) {
    const err = new Error(`Hardcover: ${message}${body.error_description ? ` (${body.error_description})` : ''}`);
    if (/jwt|token|unauthori[sz]ed|invalid.*header|access-denied/i.test(message)) err.status = 401;
    // A key that works but isn't allowed to read someone's shelves
    if (/insufficient_scope/i.test(message)) {
      err.status = 401;
      err.scope = true;
    }
    throw err;
  }
  return body.data;
}

// The ids of the books most readers finished in a window, best first
async function trendingIds(duration, limit = 100) {
  // The window is part of the query text, so only allow the known values
  if (!DURATIONS.includes(duration)) throw new Error('Unknown trending window');

  const data = await hcQuery(
    `{ books_trending(duration: ${duration}, limit: ${Math.min(100, limit)}) { ids error } }`
  );
  const result = data.books_trending;
  if (result?.error) throw new Error(`Hardcover trending: ${result.error}`);
  return (result?.ids ?? []).map(Number);
}

async function booksByIds(ids) {
  if (ids.length === 0) return [];

  const data = await hcQuery(
    `query ($ids: [Int!]) {
      books(where: { id: { _in: $ids } }, limit: 100) {
        id
        title
        book_category_id
        literary_type_id
        image { url }
        contributions { author { name } }
        default_physical_edition { isbn_13 }
        default_ebook_edition { isbn_13 }
      }
    }`,
    { ids }
  );
  return data.books ?? [];
}

// Find the same book in Google Books, which the rest of the app uses. ISBN first, then title and author.
export function toGoogle(book) {
  return cached(
    `hc-map:${book.id}`,
    async () => {
      const isbn = book.default_physical_edition?.isbn_13 ?? book.default_ebook_edition?.isbn_13;
      const author = book.contributions?.[0]?.author?.name ?? '';

      const found =
        (isbn ? await bookByIsbn(isbn) : null) ?? (await bookByTitle(book.title, author));
      if (!found) return null;
      return { ...found, posterUrl: found.posterUrl ?? book.image?.url ?? null };
    },
    24 * HOUR
  );
}

// kind: 1 for fiction only, 2 for nonfiction only, or leave it out for both
export async function hardcoverBooks({ duration, kind }) {
  const ids = await trendingIds(duration);
  const books = await booksByIds(ids);

  const position = new Map(ids.map((id, i) => [id, i]));
  const wanted = books
    .filter((b) => b.title && ![5, 6].includes(b.book_category_id)) // not fan fiction or papers
    .filter((b) => !kind || b.literary_type_id === kind)
    .sort((a, b) => position.get(a.id) - position.get(b.id))
    .slice(0, 30);

  // A failed lookup just drops that book, and isn't remembered, so it gets another chance later
  const matched = await mapLimit(wanted, 5, (b) => toGoogle(b).catch(() => null));

  const seen = new Set();
  const results = [];
  for (const book of matched) {
    if (book && !seen.has(book.externalId)) {
      seen.add(book.externalId);
      results.push(book);
    }
  }

  // If most lookups failed (say, a quota error), don't remember a nearly empty list
  if (results.length < Math.min(5, wanted.length / 2)) {
    throw new Error('Too few Hardcover books matched in Google Books');
  }
  return results;
}