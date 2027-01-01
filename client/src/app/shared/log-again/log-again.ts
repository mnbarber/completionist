import { Component, computed, inject, input, output } from '@angular/core';
import { CompletionApi } from '../../services/completion-api';
import { Completion, watchNoun } from '../../models/completion';
import { WatchInput } from '../../models/watch';
import { WatchForm } from '../watch-form/watch-form';

@Component({
  selector: 'app-log-again',
  imports: [WatchForm],
  template: `
    <app-watch-form
      [heading]="heading()"
      submitLabel="Log it"
      [mediaType]="entry().mediaType"
      [initial]="defaults()"
      (saved)="save($event)"
      (cancelled)="closed.emit()"
    />
  `,
})
export class LogAgain {
  private library = inject(CompletionApi);

  entry = input.required<Completion>();
  closed = output<void>();

  protected readonly heading = computed(() => `Log another ${watchNoun(this.entry().mediaType)}`);

  // Starts from your latest rating, marked as a repeat, dated today
  protected readonly defaults = computed<WatchInput>(() => ({
    rating: this.entry().rating,
    finishedOn: new Date().toLocaleDateString('en-CA'),
    rewatch: true,
  }));

  protected save(input: WatchInput) {
    this.library.logWatch(this.entry().id, input);
    this.closed.emit();
  }
}