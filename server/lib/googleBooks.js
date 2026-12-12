const BASE = 'https://www.googleapis.com/books/v1';

// Change this if you read in another language
const LANGUAGE = 'en';

async function gbGet(path, params = {}) {
  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  url.searchParams.set('key', process.env.GOOGLE_BOOKS_KEY);

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Google Books returned ${response.status}`);
  return response.json();
}

// Google serves some covers over plain http, which browsers block on an https site
export const httpsUrl = (url) =>
  url ? url.replace(/^http:/, 'https:').replace('&edge=curl', '') : null;

const toYear = (value) => (value ? Number(String(value).slice(0, 4)) || null : null);

export function mapVolume(volume) {
  const info = volume.volumeInfo ?? {};
  return {
    externalId: volume.id,
    title: info.title,
    year: toYear(info.publishedDate),
    posterUrl: httpsUrl(info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail),
    creator: info.authors?.[0] ?? null,
  };
}

// The same book often appears several times (hardcover, paperback, reissue), so keep one
function dedupe(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.title.toLowerCase()}|${(item.creator ?? '').toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function searchBooks(query) {
  const data = await gbGet('/volumes', {
    q: query,
    printType: 'books',
    langRestrict: LANGUAGE,
    maxResults: 30,
  });

  // Skip listings with no title or no cover, which are usually obscure scans
  const usable = (data.items ?? []).filter((v) => v.volumeInfo?.title && v.volumeInfo?.imageLinks);
  return dedupe(usable.map(mapVolume)).slice(0, 10);
}

// Browse heuristics: "popular" here means many ratings, among modern books for sale.
// Adjust these to taste.
const MIN_RATINGS = 0;
const MIN_YEAR = 2000;
const PAGE_SIZE = 40; // the most Google Books returns per request

async function listVolumes(query, startIndex) {
  const data = await gbGet('/volumes', {
    q: query,
    printType: 'books',
    langRestrict: LANGUAGE,
    filter: 'paid-ebooks',
    maxResults: PAGE_SIZE,
    startIndex,
  });
  return data.items ?? [];
}

export async function popularBooks(queries) {
  // Two pages per query gives a bigger pool to rank from
  const requests = queries.flatMap((q) =>
    [0, PAGE_SIZE].map((start) =>
      listVolumes(q, start).catch((err) => {
        console.error(`Google Books request failed (${q}, start ${start}): ${err.message}`);
        return [];
      })
    )
  );
  const volumes = (await Promise.all(requests)).flat();

  const withCover = volumes.filter((v) => v.volumeInfo?.title && v.volumeInfo.imageLinks);
  const rated = withCover.filter((v) => (v.volumeInfo.ratingsCount ?? 0) >= MIN_RATINGS);
  const modern = rated.filter((v) => (toYear(v.volumeInfo.publishedDate) ?? 0) >= MIN_YEAR);

  console.log(
    `popularBooks: fetched ${volumes.length}, with cover ${withCover.length}, ` +
      `${MIN_RATINGS}+ ratings ${rated.length}, from ${MIN_YEAR} on ${modern.length}`
  );

  const ranked = modern.sort(
    (a, b) => (b.volumeInfo.ratingsCount ?? 0) - (a.volumeInfo.ratingsCount ?? 0)
  );

  // Sorted first, so when editions repeat, the best-rated one is the one we keep
  const books = dedupe(ranked.map(mapVolume)).slice(0, 20);

  if (books.length < 5) throw new Error('Too few popular books found');
  return books;
}

// Books like this one: more by the same author, and more in the same category
export async function similarBooks(volumeId) {
  const volume = await getVolume(volumeId);
  const info = volume.volumeInfo ?? {};

  // "Fiction / Science Fiction / General" becomes "Science Fiction"
  const parts = (info.categories?.[0] ?? '').split(' / ').filter((p) => p && p !== 'General');
  const category = parts[1] ?? parts[0];
  const author = info.authors?.[0];

  const queries = [];
  if (author) queries.push(`inauthor:"${author.replace(/"/g, '')}"`);
  if (category) queries.push(`subject:"${category.replace(/"/g, '')}"`);

  const volumes = (await Promise.all(queries.map((q) => listVolumes(q, 0).catch(() => [])))).flat();

  const usable = volumes
    .filter((v) => v.id !== volumeId && v.volumeInfo?.title && v.volumeInfo.imageLinks)
    .sort((a, b) => (b.volumeInfo.ratingsCount ?? 0) - (a.volumeInfo.ratingsCount ?? 0));

  return dedupe(usable.map(mapVolume))
    .filter((b) => b.title !== info.title)
    .slice(0, 15);
}

// Find the Google Books volume for a title and author, such as one from a chart or an import
export async function bookByTitle(title, author = '') {
  // Drop subtitles and series info like ": A Novel" or "(Dune, #1)", and stray quotes
  const cleanTitle = title.split(/[:(]/)[0].replace(/"/g, '').trim();
  const cleanAuthor = author.replace(/"/g, '').trim();
  const q = cleanAuthor
    ? `intitle:"${cleanTitle}" inauthor:"${cleanAuthor}"`
    : `intitle:"${cleanTitle}"`;

  const data = await gbGet('/volumes', {
    q,
    printType: 'books',
    langRestrict: LANGUAGE,
    maxResults: 5,
  });

  const usable = (data.items ?? []).filter((v) => v.volumeInfo?.title);
  const match = usable.find((v) => v.volumeInfo.imageLinks) ?? usable[0];
  return match ? mapVolume(match) : null;
}

export async function bookByIsbn(isbn) {
  const data = await gbGet('/volumes', { q: `isbn:${isbn}`, maxResults: 1 });
  const volume = data.items?.[0];
  return volume?.volumeInfo?.title ? mapVolume(volume) : null;
}

export const getVolume = (id) => gbGet(`/volumes/${encodeURIComponent(id)}`);

// Descriptions arrive as small bits of HTML, so reduce them to plain text
export function stripHtml(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}