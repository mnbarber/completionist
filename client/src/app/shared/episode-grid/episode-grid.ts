import { Component, computed, input, output } from '@angular/core';
import { GridCell } from '../../models/episode';
import { ratingColor } from '../../models/completion';

interface DisplayCell {
  episode: number;
  watched: boolean;
  rating: number | null;
}

interface DisplaySeason {
  season: number;
  label: string;
  cells: DisplayCell[];
}

@Component({
  selector: 'app-episode-grid',
  templateUrl: './episode-grid.html',
  styleUrl: './episode-grid.css',
})
export class EpisodeGrid {
  cells = input.required<GridCell[]>();
  // Optional: the real number of episodes per season, so unwatched ones show up too
  structure = input<{ seasonNumber: number; episodeCount: number }[]>([]);
  orientation = input<'rows' | 'columns'>('rows');
  selectable = input(false);
  legend = input(false);
  seasonClicked = output<number>();

  protected readonly stars = [1, 2, 3, 4, 5];
  protected readonly color = ratingColor;

  protected readonly seasons = computed<DisplaySeason[]>(() => {
    // season -> episode -> rating
    const logged = new Map<number, Map<number, number | null>>();
    for (const c of this.cells()) {
      if (!logged.has(c.s)) logged.set(c.s, new Map());
      logged.get(c.s)!.set(c.e, c.r ?? null);
    }

    // How many squares each season gets: the larger of what you logged and what TMDB says
    const lengths = new Map<number, number>();
    for (const [season, episodes] of logged) lengths.set(season, Math.max(...episodes.keys()));
    for (const s of this.structure()) {
      if (s.seasonNumber > 0) {
        lengths.set(s.seasonNumber, Math.max(lengths.get(s.seasonNumber) ?? 0, s.episodeCount));
      }
    }

    return [...lengths.keys()]
      .sort((a, b) => a - b)
      .map((season) => {
        const entries = logged.get(season);
        const cells: DisplayCell[] = [];
        for (let episode = 1; episode <= lengths.get(season)!; episode++) {
          cells.push({
            episode,
            watched: entries?.has(episode) ?? false,
            rating: entries?.get(episode) ?? null,
          });
        }
        return { season, label: season === 0 ? 'SP' : `S${season}`, cells };
      });
  });

  protected readonly summary = computed(() => {
    const watched = this.cells().length;
    const rated = this.cells().filter((c) => c.r).length;
    return `Episode ratings: ${watched} watched, ${rated} rated`;
  });

  protected tip(season: number, cell: DisplayCell): string {
    const name = `S${season} E${cell.episode}`;
    if (cell.rating) return `${name}: ${cell.rating} ${cell.rating === 1 ? 'star' : 'stars'}`;
    return cell.watched ? `${name}: watched, not rated` : `${name}: not watched`;
  }
}