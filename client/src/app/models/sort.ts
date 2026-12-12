import { MediaType } from './completion';

export type SortKey = 'default' | 'mine' | 'theirs' | 'all' | 'release' | 'title';
export type SortDir = 'asc' | 'desc';

export interface SortOption {
  key: SortKey;
  label: string;
}

export interface SortState {
  key: SortKey;
  dir: SortDir;
}

// Which way each sort starts: best rated, newest, and A to Z first
export const NATURAL_DIR: Record<SortKey, SortDir> = {
  default: 'asc',
  mine: 'desc',
  theirs: 'desc',
  all: 'desc',
  release: 'desc',
  title: 'asc',
};

// Shows air, books are published, movies and games are released
export function releaseLabel(type?: MediaType): string {
  if (type === 'tv') return 'Air date';
  if (type === 'book') return 'Published';
  return 'Release date';
}

type Value = number | string | null | undefined;

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

// Leading "The", "A" or "An" is skipped, the way a shelf would be
const sortTitle = (title: string) => title.replace(/^(the|an?)\s+/i, '');

/**
 * Sorts a copy of items. Items with no value (unrated, no year) always go last,
 * whichever way the sort runs. Ties fall back to the title.
 */
export function sortItems<T extends { title: string }>(
  items: readonly T[],
  state: SortState,
  valueOf: (item: T) => Value
): T[] {
  if (state.key === 'default') {
    return state.dir === 'asc' ? [...items] : [...items].reverse();
  }

  const flip = state.dir === 'desc' ? -1 : 1;
  const byTitle = (a: T, b: T) => collator.compare(sortTitle(a.title), sortTitle(b.title));

  return [...items].sort((a, b) => {
    if (state.key === 'title') return flip * byTitle(a, b);

    const va = valueOf(a);
    const vb = valueOf(b);
    const missingA = va === null || va === undefined;
    const missingB = vb === null || vb === undefined;
    if (missingA || missingB) {
      if (missingA && missingB) return byTitle(a, b);
      return missingA ? 1 : -1;
    }

    const diff =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : collator.compare(String(va), String(vb));
    return diff !== 0 ? flip * diff : byTitle(a, b);
  });
}

// Remembers a page's sort between visits
export function loadSort(storageKey: string, options: SortOption[]): SortState {
  const fallback: SortState = { key: options[0].key, dir: NATURAL_DIR[options[0].key] };
  try {
    const saved = JSON.parse(localStorage.getItem(`sort:${storageKey}`) ?? 'null');
    if (
      saved &&
      options.some((o) => o.key === saved.key) &&
      (saved.dir === 'asc' || saved.dir === 'desc')
    ) {
      return { key: saved.key, dir: saved.dir };
    }
  } catch {
    // Storage can be blocked or hold junk; use the first option
  }
  return fallback;
}

export function saveSort(storageKey: string, state: SortState) {
  try {
    localStorage.setItem(`sort:${storageKey}`, JSON.stringify(state));
  } catch {
    // Not worth bothering anyone over
  }
}
