export interface SteamStatus {
  connected: boolean;
  personaName: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
  lastSyncAt: string | null;
  autoSync: boolean;
  unmatched: string[]; // played games we couldn't find in the game database
}

export interface SteamResult {
  added: number; // new games in your library
  moved: number; // Want to play -> Currently playing
  completed: string[]; // titles finished with 100% of their achievements
  cards: number; // new "Finished it?" questions
  updated: number;
  failed: number;
  unmatched: string[];
}

export interface SteamBatch extends SteamResult {
  done: boolean;
  nextOffset: number;
  totalGames: number;
}

// A "Finished it?" card
export interface SteamPrompt {
  id: string;
  rawgId: string;
  title: string;
  posterUrl: string | null;
  year: number | null;
  playtime: number; // minutes
  lastPlayed: string | null;
  achieved: number;
  total: number;
}

export interface Achievement {
  key: string;
  name: string;
  description: string;
  icon: string;
  gray: string;
  percent: number | null; // share of all Steam players who have it
  unlockedAt: number | null; // unix seconds; 0 means unlocked at an unknown time
}

export interface AchievementSet {
  appId: number;
  total: number;
  achieved: number;
  items: Achievement[]; // unlocked first, in the order you got them
}

// A game's page: the same, plus whether the list is yours
export interface GameAchievements extends AchievementSet {
  connected: boolean;
  played: boolean;
}

export type AchievementMap = Record<string, AchievementSet>; // keyed by library entry id

// "40 hours", "45 minutes"
export function playtimeLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.round(minutes / 6) / 10;
  const shown = hours >= 10 ? Math.round(hours) : hours;
  return `${shown} ${shown === 1 ? 'hour' : 'hours'}`;
}
