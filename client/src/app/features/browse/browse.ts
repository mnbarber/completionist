import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import {
  BROWSE_LISTS,
  Completion,
  LIBRARY_TABS,
  LibraryKind,
  MediaType,
  detailLink,
  statusLabel,
  watchNoun
} from '../../models/completion';
import { AnimeInfo, AnimeSeason, SearchResult } from '../../models/search-result';
import { map } from 'rxjs';
import { BrowseApi } from '../../services/browse-api';
import { CompletionApi } from '../../services/completion-api';
import { MovieForm } from '../../shared/movie-form/movie-form';
import { LogAgain } from '../../shared/log-again/log-again';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { Auth } from '../../core/auth';

type Season = { season: AnimeSeason; year: number };
const SEASONS: AnimeSeason[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const SEASON_SECTIONS = [
  { label: 'TV', formats: ['TV', 'TV_SHORT'] },
  { label: 'Web series', formats: ['ONA'] },
  { label: 'Films', formats: ['MOVIE'] },
];
const FORMAT_LABELS: Record<string, string> = { TV: 'TV', TV_SHORT: 'TV short', ONA: 'Web', MOVIE: 'Film' };

@Component({
  selector: 'app-browse',
  imports: [Spinner, MovieForm, RouterLink, LogAgain, ModalDialog, NgTemplateOutlet],
  templateUrl: './browse.html',
  styleUrl: './browse.css',
})
export class Browse {
  protected readonly auth = inject(Auth);
  private browseApi = inject(BrowseApi);
  private library = inject(CompletionApi);

  protected readonly typeTabs = LIBRARY_TABS;
  protected readonly label = statusLabel;
  protected readonly detailLink = detailLink;

  protected readonly activeType = signal<LibraryKind>('movie');
  protected readonly chosenList = signal<string | null>(null);
  protected readonly selected = signal<SearchResult | null>(null);

  protected readonly items = signal<SearchResult[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly noun = watchNoun;
  protected readonly relog = signal<Completion | null>(null);

  protected readonly modalOpen = computed(() => !!(this.relog() || this.selected()));
  protected readonly modalLabel = computed(() => (this.relog() ? 'Log another' : 'Log it'));

  protected closeModal() {
    this.relog.set(null);
    this.selected.set(null);
  }

  protected beginRelog(item: SearchResult) {
    if (this.auth.needLogin()) return;
    this.relog.set(this.library.entryFor(item.mediaType, item.externalId) ?? null);
  }

  // For You is built from your own ratings, so guests don't get it
  protected readonly lists = computed(() =>
    BROWSE_LISTS[this.activeType()].filter((l) => l.id !== 'foryou' || this.auth.user())
  );

  protected readonly activeList = computed(() => {
    const lists = this.lists();
    const picked = this.chosenList();
    return lists.find((l) => l.id === picked)?.id ?? lists[0].id;
  });

  // The anime seasonal chart. Null asks for the season airing now; the server says which that is.
  protected readonly seasonal = computed(() => this.activeType() === 'anime' && this.activeList() === 'season');
  private readonly pickedSeason = signal<Season | null>(null);
  protected readonly shownSeason = signal<Season | null>(null);

  // AniList's season pages split by format, so this does too
  protected readonly sections = computed(() => {
    const items = this.items();
    if (!this.seasonal()) return [{ label: '', items }];
    return SEASON_SECTIONS.map((s) => ({
      label: s.label,
      items: items.filter((i) => s.formats.includes(i.anime?.format ?? '')),
    })).filter((s) => s.items.length);
  });

  // Bumped by Try again, to load the same list once more
  protected readonly attempt = signal(0);

  constructor() {
    effect((onCleanup) => {
      this.attempt();
      const type = this.activeType();
      const list = this.activeList();
      const seasonal = this.seasonal();
      const when = this.pickedSeason();

      this.loading.set(true);
      this.error.set('');
      this.items.set([]);

      const request = seasonal
        ? this.browseApi.animeSeason(when).pipe(
            map((chart) => {
              this.shownSeason.set({ season: chart.season, year: chart.year });
              return chart.items;
            })
          )
        : this.browseApi.list(type, list);

      const sub = request.subscribe({
        next: (data) => {
          this.items.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load this list.');
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  protected seasonLabel(s: Season) {
    return `${s.season[0]}${s.season.slice(1).toLowerCase()} ${s.year}`;
  }

  // Seasons as a running count, to step through them and to stop a couple past this one,
  // after which nothing's been announced yet
  private seasonIndex = (s: Season) => s.year * 4 + SEASONS.indexOf(s.season);
  private readonly nowIndex = (() => {
    const now = new Date();
    return now.getUTCFullYear() * 4 + Math.floor(now.getUTCMonth() / 3);
  })();

  protected canStep(by: 1 | -1) {
    const shown = this.shownSeason();
    if (!shown || this.loading()) return false;
    return by < 0 || this.seasonIndex(shown) < this.nowIndex + 2;
  }

  protected stepSeason(by: 1 | -1) {
    const shown = this.shownSeason();
    if (!shown || !this.canStep(by)) return;
    const i = this.seasonIndex(shown) + by;
    this.pickedSeason.set({ season: SEASONS[i % 4], year: Math.floor(i / 4) });
  }

  protected readonly formatLabel = (a: AnimeInfo) => FORMAT_LABELS[a.format] ?? a.format;

  // "Ep 5 in 2d 4h", while there's an episode still to come
  protected nextEpisode(a: AnimeInfo) {
    if (!a.next) return null;
    const ms = a.next.at - Date.now();
    if (ms <= 0) return null;
    const hours = Math.round(ms / 3_600_000);
    const days = Math.floor(hours / 24);
    const when = days ? `${days}d ${hours % 24}h` : hours ? `${hours}h` : 'under an hour';
    return `Ep ${a.next.episode} in ${when}`;
  }

  protected statusOf(item: SearchResult) {
    return this.library.statusOf(item.mediaType, item.externalId);
  }

  protected switchType(type: LibraryKind) {
    this.activeType.set(type);
    this.chosenList.set(null);
  }

  protected addTo(item: SearchResult, status: 'want' | 'current') {
    if (this.auth.needLogin()) return;
    this.library.addFromResult(item, status);
  }

  protected addCompleted(data: Omit<Completion, 'id'>) {
    const item = this.selected();
    if (item) this.library.addCompleted(item, data);
    this.selected.set(null);
  }
}