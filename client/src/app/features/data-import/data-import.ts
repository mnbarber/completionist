import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CompletionApi } from '../../services/completion-api';
import { ImportApi, ImportResult } from '../../services/import-api';
import { ImportItem, parseGoodreads, parseLetterboxd, readFiles } from '../../services/import-parsers';
import { Toast } from '../../core/toast';

type Source = 'letterboxd' | 'goodreads';
type Stage = 'choose' | 'ready' | 'running' | 'done';

interface Outcomes {
  added: number;
  duplicate: number;
  invalid: number;
  unmatched: string[];
  failed: string[];
}

const CHUNK = 10;

@Component({
  selector: 'app-data-import',
  imports: [Spinner, RouterLink],
  templateUrl: './data-import.html',
  styleUrl: './data-import.css',
})
export class DataImport {
  private api = inject(ImportApi);
  private library = inject(CompletionApi);
  private toast = inject(Toast);

  protected readonly source = signal<Source>('letterboxd');
  protected readonly stage = signal<Stage>('choose');
  protected readonly items = signal<ImportItem[]>([]);
  protected readonly messages = signal<string[]>([]);
  protected readonly includeWant = signal(true);
  protected readonly includeReviews = signal(true);
  protected readonly progress = signal({ done: 0, total: 0 });
  protected readonly undone = signal(false);
  protected readonly outcomes = signal<Outcomes>({
    added: 0,
    duplicate: 0,
    invalid: 0,
    unmatched: [],
    failed: [],
  });

  private importId = '';
  private cancelRequested = false;

  protected readonly hasWant = computed(() => this.items().some((i) => i.status === 'want'));
  protected readonly hasReviews = computed(() =>
    this.items().some((i) => i.watches?.some((w) => w.review))
  );

  // What will actually be imported, after the checkboxes are applied
  protected readonly selected = computed(() =>
    this.items()
      .filter((i) => this.includeWant() || i.status !== 'want')
      .map((i) =>
        this.includeReviews()
          ? i
          : { ...i, watches: i.watches?.map((w) => ({ ...w, review: undefined })) }
      )
  );

  protected readonly counts = computed(() => {
    const items = this.selected();
    return {
      done: items.filter((i) => i.status === 'done').length,
      current: items.filter((i) => i.status === 'current').length,
      want: items.filter((i) => i.status === 'want').length,
      dropped: items.filter((i) => i.status === 'dropped').length,
    };
  });

  protected readonly percent = computed(() => {
    const p = this.progress();
    return p.total ? Math.round((p.done / p.total) * 100) : 0;
  });

  protected setSource(source: Source) {
    this.source.set(source);
    this.reset();
  }

  protected reset() {
    this.stage.set('choose');
    this.items.set([]);
    this.messages.set([]);
    this.undone.set(false);
  }

  protected async onFiles(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;

    try {
      const sources = await readFiles(files);
      const result =
        this.source() === 'letterboxd' ? parseLetterboxd(sources) : parseGoodreads(sources);

      this.items.set(result.items);
      this.messages.set(result.messages);
      this.importId = crypto.randomUUID();
      this.undone.set(false);
      this.stage.set(result.items.length > 0 ? 'ready' : 'choose');
    } catch {
      this.messages.set(["Couldn't read that file. Is it the export from the site?"]);
    }

    input.value = ''; // so choosing the same file again still works
  }

  protected async start() {
    const items = this.selected();
    if (items.length === 0) return;

    this.cancelRequested = false;
    this.outcomes.set({ added: 0, duplicate: 0, invalid: 0, unmatched: [], failed: [] });
    this.progress.set({ done: 0, total: items.length });
    this.stage.set('running');

    for (let i = 0; i < items.length; i += CHUNK) {
      if (this.cancelRequested) break;

      const chunk = items.slice(i, i + CHUNK);
      try {
        const { results } = await firstValueFrom(this.api.send(this.importId, chunk));
        this.record(results);
      } catch {
        this.outcomes.update((o) => ({ ...o, failed: [...o.failed, ...chunk.map((c) => c.title)] }));
      }
      this.progress.update((p) => ({ ...p, done: Math.min(p.total, i + chunk.length) }));
    }

    this.library.load();
    this.stage.set('done');
  }

  protected cancel() {
    this.cancelRequested = true;
  }

  protected undo() {
    this.api.undo(this.importId).subscribe({
      next: ({ deleted }) => {
        this.undone.set(true);
        this.library.load();
        this.toast.show(`Removed ${deleted} imported entries.`);
      },
      error: () => this.toast.show('Could not undo the import. Please try again.', 'error'),
    });
  }

  private record(results: ImportResult[]) {
    this.outcomes.update((o) => {
      const next = { ...o, unmatched: [...o.unmatched], failed: [...o.failed] };
      for (const r of results) {
        if (r.outcome === 'added') next.added++;
        else if (r.outcome === 'duplicate') next.duplicate++;
        else if (r.outcome === 'unmatched') next.unmatched.push(r.title);
        else if (r.outcome === 'invalid') next.invalid++;
        else next.failed.push(r.title);
      }
      return next;
    });
  }
}