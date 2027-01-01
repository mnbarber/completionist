import { FinishedDatePipe } from '../finish-date/finished-date.pipe';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { CompletionApi } from '../../services/completion-api';
import { Completion, historyLabel, rewatchTag, watchNoun } from '../../models/completion';
import { WatchInput, sortWatches } from '../../models/watch';
import { StarRating } from '../star-rating/star-rating';
import { WatchForm } from '../watch-form/watch-form';

@Component({
  selector: 'app-watch-history',
  imports: [FinishedDatePipe, StarRating, WatchForm],
  templateUrl: './watch-history.html',
  styleUrl: './watch-history.css',
})
export class WatchHistory {
  private library = inject(CompletionApi);

  entry = input.required<Completion>();
  closed = output<void>();

  protected readonly adding = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly rewatchTag = rewatchTag;
  protected readonly noun = computed(() => watchNoun(this.entry().mediaType));
  // "Watches", "Reads", "Plays"
  protected readonly title = computed(() => historyLabel(this.entry().mediaType));

  protected readonly watches = computed(() =>
    sortWatches(this.library.watches().filter((w) => w.completionId === this.entry().id))
  );

  // A new watch starts from your latest rating, marked as a rewatch, dated today
  protected readonly newWatchDefaults = computed<WatchInput>(() => ({
    rating: this.entry().rating,
    finishedOn: new Date().toLocaleDateString('en-CA'),
    rewatch: true,
  }));

  protected beginAdd() {
    this.editingId.set(null);
    this.adding.set(true);
  }

  protected beginEdit(id: string) {
    this.adding.set(false);
    this.editingId.set(id);
  }

  protected saveNew(input: WatchInput) {
    this.library.logWatch(this.entry().id, input);
    this.adding.set(false);
  }

  protected saveEdit(id: string, input: WatchInput) {
    this.library.updateWatch(id, input);
    this.editingId.set(null);
  }

  protected remove(id: string) {
    if (window.confirm(`Delete this ${this.noun()}?`)) this.library.deleteWatch(id);
  }
}