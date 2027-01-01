import { Completion } from './completion';
import { Watch, sortWatches } from './watch';

export interface DiaryEntry {
  watch: Watch;
  completion: Completion;
}

export interface DiaryGroup {
  key: string;
  label: string;
  entries: DiaryEntry[];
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

export function buildDiaryEntries(watches: Watch[], completions: Completion[]): DiaryEntry[] {
  const byId = new Map(completions.map((c) => [c.id, c]));
  return sortWatches(watches)
    .map((watch) => {
      const completion = byId.get(watch.completionId);
      return completion ? { watch, completion } : null;
    })
    .filter((e): e is DiaryEntry => e !== null);
}

export function diaryYears(entries: DiaryEntry[]): number[] {
  const years = new Set<number>();
  for (const { watch } of entries) {
    if (watch.finishedOn && watch.finishedOn.length >= 4) {
      const y = Number(watch.finishedOn.slice(0, 4));
      if (Number.isInteger(y)) years.add(y);
    }
  }
  return [...years].sort((a, b) => b - a);
}

export function diaryGroupMeta(finishedOn?: string): { key: string; label: string } {
  if (!finishedOn) return { key: 'undated', label: 'Undated' };
  if (finishedOn.length >= 7) {
    const year = finishedOn.slice(0, 4);
    const monthIndex = Number(finishedOn.slice(5, 7)) - 1;
    const month = MONTHS[monthIndex];
    if (month) return { key: `${year}-${finishedOn.slice(5, 7)}`, label: `${month} ${year}` };
  }
  const year = finishedOn.slice(0, 4);
  return { key: `${year}-00`, label: `${year} (no month)` };
}

export function groupDiary(entries: DiaryEntry[]): DiaryGroup[] {
  const groups = new Map<string, DiaryGroup>();
  for (const entry of entries) {
    const { key, label } = diaryGroupMeta(entry.watch.finishedOn);
    const group = groups.get(key) ?? { key, label, entries: [] };
    group.entries.push(entry);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function diaryDay(finishedOn?: string): string {
  return finishedOn && finishedOn.length === 10 ? String(Number(finishedOn.slice(8, 10))) : '—';
}
