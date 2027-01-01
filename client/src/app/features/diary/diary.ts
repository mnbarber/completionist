import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CompletionApi } from '../../services/completion-api';
import {
  Completion,
  LIBRARY_TABS,
  LibraryKind,
  detailLink,
  onTab,
  ratingColor,
  rewatchTag,
} from '../../models/completion';
import { buildDiaryEntries, diaryDay, diaryYears, groupDiary } from '../../models/diary';
import { Spinner } from '../../shared/spinner/spinner';
import { TypeBadge } from '../../shared/type-badge/type-badge';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { WatchHistory } from '../../shared/watch-history/watch-history';

@Component({
  selector: 'app-diary',
  imports: [RouterLink, Spinner, TypeBadge, ModalDialog, WatchHistory],
  templateUrl: './diary.html',
  styleUrl: './diary.css',
})
export class Diary {
  protected readonly api = inject(CompletionApi);

  protected readonly tabs = LIBRARY_TABS;
  protected readonly kind = signal<LibraryKind | 'all'>('all');
  protected readonly year = signal<number | 'all'>('all');
  protected readonly editing = signal<Completion | null>(null);
  protected readonly revealed = signal(new Set<string>());

  protected readonly detailLink = detailLink;
  protected readonly ratingColor = ratingColor;
  protected readonly rewatchTag = rewatchTag;
  protected readonly diaryDay = diaryDay;

  protected readonly allEntries = computed(() =>
    buildDiaryEntries(this.api.watches(), this.api.completions())
  );

  protected readonly years = computed(() => diaryYears(this.allEntries()));

  protected readonly filtered = computed(() => {
    const kind = this.kind();
    const year = this.year();
    return this.allEntries().filter(({ watch, completion }) => {
      if (kind !== 'all' && !onTab(completion, kind)) return false;
      if (year !== 'all' && watch.finishedOn?.slice(0, 4) !== String(year)) return false;
      return true;
    });
  });

  protected readonly groups = computed(() => groupDiary(this.filtered()));

  protected setYear(raw: string) {
    this.year.set(raw === 'all' ? 'all' : Number(raw));
  }

  protected stars(rating: number): string {
    return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
  }

  protected revealSpoiler(watchId: string) {
    this.revealed.update((s) => new Set(s).add(watchId));
  }
}
