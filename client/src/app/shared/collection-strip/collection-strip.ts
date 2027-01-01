import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Collection, CollectionPart, progressOf } from '../../models/collection';
import { detailLink, pastVerb } from '../../models/completion';
import { CompletionApi } from '../../services/completion-api';
import { ProgressBar } from '../progress-bar/progress-bar';
import { Auth } from '../../core/auth';

// "Part of the Harry Potter Collection": your progress, then a row of every film in it
@Component({
  selector: 'app-collection-strip',
  imports: [RouterLink, ProgressBar],
  templateUrl: './collection-strip.html',
  styleUrl: './collection-strip.css',
})
export class CollectionStrip {
  protected readonly auth = inject(Auth);
  private library = inject(CompletionApi);

  readonly collection = input.required<Collection>();
  // The item whose page this is, so it can be outlined in the row
  readonly currentId = input<string>('');

  protected readonly detailLink = detailLink;

  protected readonly progress = computed(() =>
    progressOf(this.collection().parts, (t, id) => this.library.statusOf(t, id))
  );

  protected readonly verb = computed(() => pastVerb(this.collection().kind));

  protected statusOf(p: CollectionPart) {
    return this.library.statusOf(p.mediaType, p.externalId);
  }
}
