export type MediaType = 'movie' | 'tv' | 'book' | 'game';

export const MEDIA_TABS: { type: MediaType; label: string; slug: string }[] = [
  { type: 'movie', label: 'Movies', slug: 'movies' },
  { type: 'tv', label: 'Shows', slug: 'shows' },
  { type: 'book', label: 'Books', slug: 'books' },
  { type: 'game', label: 'Games', slug: 'games' },
];

// The tabs in My stuff, on profiles and in Browse. Anime isn't a media type of its own: it's
// shows and films flagged as anime, which get their own tab instead of Shows or Movies.
export type LibraryKind = MediaType | 'anime';

export const LIBRARY_TABS: { kind: LibraryKind; label: string; slug: string }[] = [
  { kind: 'movie', label: 'Movies', slug: 'movies' },
  { kind: 'tv', label: 'Shows', slug: 'shows' },
  { kind: 'anime', label: 'Anime', slug: 'anime' },
  { kind: 'book', label: 'Books', slug: 'books' },
  { kind: 'game', label: 'Games', slug: 'games' },
];

// Whether an entry belongs on a tab
export function onTab(c: { mediaType: MediaType; anime?: boolean }, kind: LibraryKind): boolean {
  if (kind === 'anime') return c.anime === true && (c.mediaType === 'tv' || c.mediaType === 'movie');
  return c.mediaType === kind && !c.anime;
}

// The media type a tab's wording follows: anime talks like shows ("Currently watching")
export const wordingType = (kind: LibraryKind): MediaType => (kind === 'anime' ? 'tv' : kind);

export const BROWSE_LISTS: Record<LibraryKind, { id: string; label: string }[]> = {
  movie: [
    { id: 'foryou', label: 'For you' },
    { id: 'trending', label: 'Trending this week' },
    { id: 'top', label: 'Top rated' },
    { id: 'new', label: 'In theaters' },
  ],
  tv: [
    { id: 'foryou', label: 'For you' },
    { id: 'trending', label: 'Trending this week' },
    { id: 'top', label: 'Top rated' },
    { id: 'new', label: 'On the air' },
  ],
  anime: [
    { id: 'foryou', label: 'For you' },
    { id: 'trending', label: 'Trending now' },
    { id: 'season', label: 'Seasonal chart' },
    { id: 'top', label: 'Top rated' },
    { id: 'movies', label: 'Popular films' },
    { id: 'top-movies', label: 'Top rated films' },
  ],
  book: [
    { id: 'foryou', label: 'For you' },
    { id: 'hc-week', label: 'Trending this week' },
    { id: 'hc-month', label: 'Trending this month' },
    { id: 'hc-year', label: 'Most read this year' },
    { id: 'hc-all', label: 'All-time most read' },
    { id: 'hc-fiction', label: 'Fiction this month' },
    { id: 'hc-nonfiction', label: 'Nonfiction this month' },
    { id: 'bestsellers', label: 'Bestsellers' },
  ],
  game: [
    { id: 'foryou', label: 'For you' },
    { id: 'trending', label: 'Popular' },
    { id: 'top', label: 'Top rated' },
    { id: 'new', label: 'New releases' },
  ],
};

// dropped: gave up on it. It can be picked back up, or finished after all.
export type Status = 'want' | 'current' | 'done' | 'dropped';

const VERB: Record<MediaType, string> = {
  movie: 'watch',
  tv: 'watch',
  book: 'read',
  game: 'play',
};
const ING: Record<MediaType, string> = {
  movie: 'watching',
  tv: 'watching',
  book: 'reading',
  game: 'playing',
};

export function statusesFor(type: LibraryKind): Status[] {
  return type === 'movie' ? ['want', 'done', 'dropped'] : ['current', 'want', 'done', 'dropped'];
}

// Where a dropped entry goes when you pick it back up (movies have no "currently watching")
export const resumeStatus = (type: MediaType): Status => (type === 'movie' ? 'want' : 'current');

// "Stop watching", "Stop reading", "Stop playing", for the drop button's tooltip
export const dropHint = (type: MediaType) => `Stop ${ING[type]} without finishing. You can pick it back up later.`;

export function statusLabel(type: MediaType, status: Status): string {
  switch (status) {
    case 'current':
      return `Currently ${ING[type]}`;
    case 'want':
      return `Want to ${VERB[type]}`;
    case 'dropped':
      return 'Dropped';
    default:
      return 'Completed';
  }
}

const PAST: Record<MediaType, string> = {
  movie: 'watched',
  tv: 'watched',
  book: 'read',
  game: 'played',
};

// "watched", "read", "played"
export const pastVerb = (type: MediaType) => PAST[type];

// "This is a rewatch", "This is a reread", "This is a replay"
export function seenBeforeLabel(type: MediaType): string {
  return `This is a ${rewatchTag(type).toLowerCase()}`;
}

const NOUN: Record<MediaType, { one: string; many: string }> = {
  movie: { one: 'watch', many: 'watches' },
  tv: { one: 'watch', many: 'watches' },
  book: { one: 'read', many: 'reads' },
  game: { one: 'play', many: 'plays' },
};

// "Movie", "Show", "Book", "Game", for small labels
export function typeLabel(type: MediaType): string {
  return { movie: 'Movie', tv: 'Show', book: 'Book', game: 'Game' }[type];
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// "watch", "read", "play"
export const watchNoun = (type: MediaType) => NOUN[type].one;

// "Watches", "Reads", "Plays", for the history button
export const historyLabel = (type: MediaType) => capitalize(NOUN[type].many);

// "Watched 3 times", "Read 2 times", "Played 4 times"
export function timesLabel(type: MediaType, count: number): string {
  return `${capitalize(PAST[type])} ${count} times`;
}

export function rewatchTag(type: MediaType): string {
  return { movie: 'Rewatch', tv: 'Rewatch', book: 'Reread', game: 'Replay' }[type];
}

// The CSS color for a rating. Half stars sit halfway between their neighbors.
export function ratingColor(rating: number): string {
  if (rating <= 0.5) return 'var(--r0)';
  const whole = Math.floor(rating);
  if (rating === whole) return `var(--r${whole})`;
  return `color-mix(in oklab, var(--r${whole}), var(--r${whole + 1}))`;
}

export function finishedYear(c: { finishedOn?: string | null }): number | null {
  return c.finishedOn ? Number(c.finishedOn.slice(0, 4)) : null;
}

export function detailLink(type: MediaType, externalId: string): string[] {
  return ['/details', type, externalId.replace('/works/', '')];
}

export interface EntryChanges {
  status?: Status;
  rating?: number;
  finishedOn?: string | null;
  rewatch?: boolean;
  review?: string;
  spoiler?: boolean;
  today?: string; // your own date, so a drop is dated in your time zone
}

export interface Completion {
  id: string;
  mediaType: MediaType;
  status: Status;
  title: string;
  year?: number;
  creator?: string;
  rating?: number;
  finishedOn?: string;
  droppedOn?: string;
  rewatch?: boolean;
  watchCount?: number;
  review?: string;
  spoiler?: boolean;
  externalId?: string;
  posterUrl?: string;
  anime?: boolean; // shows and films only; see LIBRARY_TABS
}