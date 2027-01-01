import { MediaType } from './completion';
import { AlertSettings } from './notification';

export type ReleaseKind = 'season' | 'movie' | 'book' | 'game';

export interface UpcomingRelease {
  key: string;
  kind: ReleaseKind;
  phase: 'upcoming' | 'out';
  reason: 'library' | 'author' | 'series';
  mediaType: MediaType;
  externalId: string | null;
  url?: string | null;
  title: string;
  detail: string;
  posterUrl: string | null;
  releaseOn: string | null;
}

export interface UpcomingResponse {
  items: UpcomingRelease[];
  settings: AlertSettings;
}

export interface CalendarDay {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  items: UpcomingRelease[];
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number) => String(n).padStart(2, '0');

export function monthLabel(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`;
}

export function buildCalendarMonth(
  year: number,
  month: number,
  items: UpcomingRelease[],
  today = new Date().toLocaleDateString('en-CA')
): CalendarDay[] {
  const byDate = new Map<string, UpcomingRelease[]>();
  for (const item of items) {
    if (!item.releaseOn || item.releaseOn.length < 10) continue;
    const key = item.releaseOn.slice(0, 10);
    const list = byDate.get(key) ?? [];
    list.push(item);
    byDate.set(key, list);
  }

  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;

  const cells: CalendarDay[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(Date.UTC(year, month, 1 - firstDow + i));
    const iso = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    cells.push({
      iso,
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month && d.getUTCFullYear() === year,
      isToday: iso === today,
      items: byDate.get(iso) ?? [],
    });
  }
  return cells;
}

export function nextReleaseMonth(
  items: UpcomingRelease[],
  today = new Date().toLocaleDateString('en-CA')
): { year: number; month: number; label: string } | null {
  const dated = items
    .map((i) => i.releaseOn?.slice(0, 10))
    .filter((d): d is string => Boolean(d && d.length === 10))
    .sort();
  const pick = dated.find((d) => d >= today) ?? dated.at(-1);
  if (!pick) return null;
  const year = Number(pick.slice(0, 4));
  const month = Number(pick.slice(5, 7)) - 1;
  return { year, month, label: monthLabel(year, month) };
}

export function fullReleaseDate(releaseOn: string | null): string {
  if (!releaseOn || releaseOn.length < 10) return 'Release date TBA';
  return new Date(`${releaseOn.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function countdownLabel(
  releaseOn: string | null,
  today = new Date().toLocaleDateString('en-CA')
): string {
  if (!releaseOn || releaseOn.length < 10) return 'Date TBA';
  const diff = Math.round(
    (Date.parse(`${releaseOn.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      (24 * 60 * 60 * 1000)
  );
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1) return `In ${diff} days`;
  if (diff === -1) return 'Yesterday';
  return `${Math.abs(diff)} days ago`;
}

export function reasonLabel(item: UpcomingRelease): string {
  if (item.kind === 'season') return 'New season';
  if (item.reason === 'author') return 'Author you read';
  if (item.reason === 'series') return 'Series you play';
  return 'On your want list';
}
