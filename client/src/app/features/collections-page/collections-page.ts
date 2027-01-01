import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Spinner } from '../../shared/spinner/spinner';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { CollectionsApi } from '../../services/collections-api';
import { CompletionApi } from '../../services/completion-api';
import { Collection, CollectionPart, Progress, progressOf } from '../../models/collection';

type Tab = 'progress' | 'complete' | 'start';

interface Row {
  collection: Collection;
  progress: Progress;
  next: CollectionPart | null; // the first released film you haven't finished
}

// My stuff > Collections: every movie collection you've started, closest to done first
@Component({
  selector: 'app-collections-page',
  imports: [RouterLink, Spinner, ProgressBar],
  templateUrl: './collections-page.html',
  styleUrl: './collections-page.css',
})
export class CollectionsPage {
  private api = inject(CollectionsApi);
  private library = inject(CompletionApi);

  protected readonly collections = signal<Collection[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly tab = signal<Tab>('progress');

  // Worked out here, not on the server, so logging a film updates the bars right away
  private readonly rows = computed<Row[]>(() =>
    this.collections().map((collection) => {
      const statusOf = this.library.statusOf.bind(this.library);
      return {
        collection,
        progress: progressOf(collection.parts, statusOf),
        next: collection.parts.find((p) => p.released && statusOf(p.mediaType, p.externalId) !== 'done') ?? null,
      };
    })
  );

  protected readonly groups = computed(() => {
    const rows = this.rows();
    const byName = (a: Row, b: Row) => a.collection.name.localeCompare(b.collection.name);
    return {
      // Closest to finished first: highest percent, then fewest left
      progress: rows
        .filter((r) => r.progress.done > 0 && !r.progress.complete)
        .sort(
          (a, b) =>
            b.progress.percent - a.progress.percent ||
            a.progress.total - a.progress.done - (b.progress.total - b.progress.done) ||
            byName(a, b)
        ),
      complete: rows.filter((r) => r.progress.complete).sort(byName),
      // Only saved to your want list so far
      start: rows.filter((r) => r.progress.done === 0).sort(byName),
    };
  });

  // "You've completed 2 collections and have 5 on the go."
  protected readonly summary = computed(() => {
    const { complete, progress } = this.groups();
    const n = (count: number, word: string) => `${count} ${count === 1 ? word : word + 's'}`;
    if (complete.length && progress.length)
      return `You've completed ${n(complete.length, 'collection')} and have ${progress.length} on the go.`;
    if (complete.length) return `You've completed ${n(complete.length, 'collection')}.`;
    if (progress.length) return `You have ${n(progress.length, 'collection')} on the go.`;
    return "You've saved films from these, but haven't started any yet.";
  });

  protected readonly shown = computed(() => this.groups()[this.tab()]);

  constructor() {
    // Opening on an empty "In progress" tab would look broken, so pick one with something in it
    effect(() => {
      const g = this.groups();
      if (this.loading() || g[this.tab()].length) return;
      const firstFull = (['progress', 'complete', 'start'] as Tab[]).find((t) => g[t].length);
      if (firstFull) this.tab.set(firstFull);
    });

    this.api.mine().subscribe({
      next: (list) => {
        this.collections.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error ?? 'Could not load your collections right now.');
        this.loading.set(false);
      },
    });
  }
}
