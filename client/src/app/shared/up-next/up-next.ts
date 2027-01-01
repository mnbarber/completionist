import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { UpNextApi } from '../../services/up-next-api';
import { EpisodeApi } from '../../services/episode-api';
import { Toast } from '../../core/toast';
import { UpNextItem } from '../../models/up-next';

@Component({
  selector: 'app-up-next',
  imports: [RouterLink],
  templateUrl: './up-next.html',
  styleUrl: './up-next.css',
})
export class UpNext implements OnInit {
  private api = inject(UpNextApi);
  private episodes = inject(EpisodeApi);
  private toast = inject(Toast);

  protected readonly items = signal<UpNextItem[]>([]);
  protected readonly open = signal(false);
  protected readonly busy = signal(new Set<string>());

  ngOnInit() {
    this.api.list().subscribe({
      next: (data) => this.items.set(data),
      error: () => {},
    });
  }

  protected code(item: UpNextItem): string {
    return `S${item.seasonNumber} E${item.episodeNumber}`;
  }

  protected markWatched(item: UpNextItem) {
    if (this.busy().has(item.completionId)) return;
    this.setBusy(item.completionId, true);

    this.episodes
      .mark(item.completionId, item.seasonNumber, item.episodeNumber)
      .pipe(switchMap(() => this.api.forShow(item.completionId)))
      .subscribe({
        next: (updated) => {
          const next = updated[0];
          if (next) {
            this.items.update((list) =>
              list.map((x) => (x.completionId === item.completionId ? next : x))
            );
          } else {
            this.items.update((list) => list.filter((x) => x.completionId !== item.completionId));
            this.toast.show(`All caught up on ${item.title}!`);
          }
          this.setBusy(item.completionId, false);
        },
        error: () => {
          this.toast.show('Could not mark that episode watched.', 'error');
          this.setBusy(item.completionId, false);
        },
      });
  }

  private setBusy(id: string, on: boolean) {
    this.busy.update((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
