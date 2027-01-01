export interface UpNextItem {
  completionId: string;
  externalId: string;
  title: string;
  anime: boolean;
  posterUrl: string | null;
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string;
  airDate: string | null;
  runtime: number | null;
  stillUrl: string | null;
  seasonWatched: number;
  seasonTotal: number;
  remainingInSeason: number;
}
