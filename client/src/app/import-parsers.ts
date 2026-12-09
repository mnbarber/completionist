import { strFromU8, unzipSync } from 'fflate';
import { Status } from './models/completion';

export interface ImportWatch {
  rating?: number;
  finishedOn?: string;
  rewatch?: boolean;
  notes?: string;
}

export interface ImportItem {
  mediaType: 'movie' | 'book';
  status: Status;
  title: string;
  year?: number | null;
  author?: string;
  isbn13?: string;
  watches?: ImportWatch[];
}

export interface SourceFile {
  name: string;
  text: string;
}

export interface ParseResult {
  items: ImportItem[];
  messages: string[];
}

// A small CSV reader that handles quoted fields, commas and line breaks inside quotes
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  // Some exports start with an invisible byte order mark
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'; // a doubled quote is a literal quote
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const [header, ...body] = rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (!header) return [];
  const names = header.map((h) => h.trim());
  return body.map((cells) => Object.fromEntries(names.map((name, i) => [name, cells[i] ?? ''])));
}

// Accepts CSV files, or a ZIP (we open it and keep just the CSV files that matter)
export async function readFiles(files: File[]): Promise<SourceFile[]> {
  const out: SourceFile[] = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      const unzipped = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (entry) =>
          /\.csv$/i.test(entry.name) && !/(^|\/)(deleted|lists|likes|orphaned)\//i.test(entry.name),
      });
      for (const [name, bytes] of Object.entries(unzipped)) {
        out.push({ name, text: strFromU8(bytes) });
      }
    } else {
      out.push({ name: file.name, text: await file.text() });
    }
  }
  return out;
}

const baseName = (name: string) => name.split('/').pop()!.toLowerCase();

// Letterboxd ratings are in half stars, and so are ours
function toStars(value: string | undefined): number | undefined {
  const n = parseFloat(value ?? '');
  if (!n || n <= 0) return undefined;
  return Math.min(5, Math.max(0.5, Math.round(n * 2) / 2));
}

interface FilmDraft {
  title: string;
  year: number | null;
  rating?: number;
  watches: ImportWatch[];
}

function buildWatches(film: FilmDraft): ImportWatch[] {
  // No diary entries: a single watch with the film's rating and no date
  if (film.watches.length === 0) return [{ rating: film.rating }];

  // Oldest first, with undated watches counted as the oldest
  const ordered = [...film.watches].sort((a, b) =>
    (a.finishedOn ?? '').localeCompare(b.finishedOn ?? '')
  );

  // Every watch after the first is a rewatch by definition
  ordered.forEach((w, i) => {
    if (i > 0) w.rewatch = true;
  });

  // Letterboxd keeps one current rating per film, so give it to the latest watch if that has none
  const latest = ordered[ordered.length - 1];
  if (film.rating && !latest.rating) latest.rating = film.rating;
  return ordered;
}

export function parseLetterboxd(files: SourceFile[]): ParseResult {
  const tables = new Map(files.map((f) => [baseName(f.name), parseCsv(f.text)]));
  const messages: string[] = [];
  const films = new Map<string, FilmDraft>();

  const draftFor = (row: Record<string, string>): FilmDraft | null => {
    const title = row['Name']?.trim();
    if (!title) return null;
    const year = Number(row['Year']) || null;
    const key = `${title}|${year}`;
    let draft = films.get(key);
    if (!draft) {
      draft = { title, year, watches: [] };
      films.set(key, draft);
    }
    return draft;
  };

  for (const row of tables.get('watched.csv') ?? []) draftFor(row);

  for (const row of tables.get('ratings.csv') ?? []) {
    const draft = draftFor(row);
    const stars = toStars(row['Rating']);
    if (draft && stars) draft.rating = stars;
  }

  // Each diary row is one watch. "Watched Date" is when you saw it; "Date" is only when you logged it
  for (const row of tables.get('diary.csv') ?? []) {
    const draft = draftFor(row);
    if (!draft) continue;
    draft.watches.push({
      rating: toStars(row['Rating']),
      finishedOn: row['Watched Date']?.trim() || undefined,
      rewatch: /^(yes|true|1)$/i.test(row['Rewatch']?.trim() ?? ''),
    });
  }

  const items: ImportItem[] = [...films.values()].map((film) => ({
    mediaType: 'movie',
    status: 'done',
    title: film.title,
    year: film.year,
    watches: buildWatches(film),
  }));

  const seen = new Set(films.keys());
  for (const row of tables.get('watchlist.csv') ?? []) {
    const title = row['Name']?.trim();
    const year = Number(row['Year']) || null;
    if (!title || seen.has(`${title}|${year}`)) continue;
    items.push({ mediaType: 'movie', status: 'want', title, year });
  }

  if (items.length === 0) {
    messages.push(
      "Couldn't find any films. Choose the ZIP from Letterboxd, or files like watched.csv, ratings.csv, diary.csv and watchlist.csv."
    );
  } else {
    if (!tables.has('diary.csv')) messages.push('No diary.csv found, so entries will have no watched dates.');
    if (!tables.has('ratings.csv') && !tables.has('diary.csv')) {
      messages.push('No ratings.csv found, so entries will have no ratings.');
    }
  }
  return { items, messages };
}

const SHELF_STATUS: Record<string, Status> = {
  read: 'done',
  'currently-reading': 'current',
  'to-read': 'want',
};

// Goodreads writes ISBNs like ="9780441013593" so spreadsheets don't mangle them
function cleanIsbn(value: string | undefined): string | undefined {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length === 13 ? digits : undefined;
}

// Goodreads dates look like 2021/03/14
function toIsoDate(value: string | undefined): string | undefined {
  const iso = (value ?? '').trim().replace(/\//g, '-');
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : undefined;
}

function cleanReview(value: string | undefined): string | undefined {
  const text = (value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, 2000);
  return text || undefined;
}

export function parseGoodreads(files: SourceFile[]): ParseResult {
  const file = files.find((f) => /\.csv$/i.test(f.name));
  if (!file) return { items: [], messages: ['Choose goodreads_library_export.csv.'] };

  const rows = parseCsv(file.text);
  const messages: string[] = [];
  const items: ImportItem[] = [];

  if (rows.length > 0 && !('Exclusive Shelf' in rows[0])) {
    messages.push('This does not look like a Goodreads export (no "Exclusive Shelf" column).');
    return { items, messages };
  }

  let skipped = 0;
  for (const row of rows) {
    const title = row['Title']?.trim();
    if (!title) continue;

    const shelf = row['Exclusive Shelf']?.trim().toLowerCase();
    const status = shelf ? SHELF_STATUS[shelf] : undefined;
    if (!status) {
      skipped++;
      continue;
    }

        const isDone = status === 'done';
    const rating = Number(row['My Rating']);
    items.push({
      mediaType: 'book',
      status,
      title,
      author: row['Author']?.trim() || undefined,
      isbn13: cleanIsbn(row['ISBN13']),
      watches: isDone
        ? [
            {
              rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : undefined,
              finishedOn: toIsoDate(row['Date Read']),
              rewatch: (Number(row['Read Count']) || 0) > 1,
              notes: cleanReview(row['My Review']),
            },
          ]
        : undefined,
    });
  }

  if (items.length === 0 && messages.length === 0) messages.push("Couldn't find any books in that file.");
  if (skipped > 0) {
    messages.push(`${skipped} books on other shelves (like did-not-finish) will be skipped.`);
  }
  return { items, messages };
}