import { Spinner } from '../spinner/spinner';
import { DeleteAccount } from '../delete-account/delete-account';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { PeopleApi } from '../../services/people-api';
import { CompletionApi } from '../../services/completion-api';
import { Completion, typeLabel } from '../../models/completion';

const MAX_FAVORITES = 5;
const MAX_CHOICES = 40;

@Component({
  selector: 'app-profile-edit',
  imports: [Spinner, ReactiveFormsModule, DeleteAccount],
  templateUrl: './profile-edit.html',
  styleUrl: './profile-edit.css',
})
export class ProfileEdit implements OnInit {
  private fb = inject(FormBuilder);
  private api = inject(PeopleApi);
  private library = inject(CompletionApi);

  displayName = input('');
  bio = input('');
  favorites = input<Completion[]>([]);
  saved = output<{ displayName: string; bio: string; favorites: Completion[] }>();
  cancelled = output<void>();

  busy = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    displayName: ['', Validators.maxLength(40)],
    bio: ['', Validators.maxLength(160)],
  });

  // ---- Favorites ----

  protected readonly typeLabel = typeLabel;
  protected readonly picks = signal<Completion[]>([]);
  protected readonly pickerOpen = signal(false);
  protected readonly query = signal('');
  private dragFrom: number | null = null;
  protected readonly dragOver = signal<number | null>(null);

  // Always five slots; the empty ones are for adding
  protected readonly slots = computed(() =>
    Array.from({ length: MAX_FAVORITES }, (_, i) => this.picks()[i] ?? null)
  );
  protected readonly full = computed(() => this.picks().length >= MAX_FAVORITES);

  // Anything you've started or finished, best rated first, that isn't picked yet
  protected readonly choices = computed(() => {
    const picked = new Set(this.picks().map((p) => p.id));
    const q = this.query().trim().toLowerCase();
    return this.library
      .completions()
      .filter((c) => c.status !== 'want' && c.status !== 'dropped' && !picked.has(c.id))
      .filter((c) => !q || c.title.toLowerCase().includes(q))
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title))
      .slice(0, MAX_CHOICES);
  });

  ngOnInit() {
    this.form.setValue({ displayName: this.displayName(), bio: this.bio() });
    this.picks.set(this.favorites());
  }

  protected openPicker() {
    if (this.full()) return;
    this.pickerOpen.set(true);
  }

  protected add(c: Completion) {
    if (this.full()) return;
    this.picks.update((list) => [...list, c]);
    if (this.full()) this.pickerOpen.set(false);
  }

  protected removeAt(i: number) {
    this.picks.update((list) => list.filter((_, j) => j !== i));
  }

  protected move(from: number, to: number) {
    const list = [...this.picks()];
    if (to < 0 || to >= list.length || from === to) return;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    this.picks.set(list);
  }

  // Drag a poster onto another slot to swap their order
  protected onDragStart(i: number, event: DragEvent) {
    this.dragFrom = i;
    event.dataTransfer?.setData('text/plain', String(i)); // Firefox needs some data to drag
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected onDragOver(i: number, event: DragEvent) {
    if (this.dragFrom === null || i >= this.picks().length) return;
    event.preventDefault(); // allows dropping here
    this.dragOver.set(i);
  }

  protected onDrop(i: number, event: DragEvent) {
    event.preventDefault();
    if (this.dragFrom !== null) this.move(this.dragFrom, i);
    this.onDragEnd();
  }

  protected onDragEnd() {
    this.dragFrom = null;
    this.dragOver.set(null);
  }

  save() {
    if (this.form.invalid) return;
    this.busy.set(true);
    this.error.set('');

    const { displayName, bio } = this.form.getRawValue();
    forkJoin([
      this.api.updateProfile(displayName, bio),
      this.api.saveFavorites(this.picks().map((p) => p.id)),
    ]).subscribe({
      next: ([p, favorites]) => {
        this.busy.set(false);
        this.saved.emit({ displayName: p.displayName, bio: p.bio, favorites });
      },
      error: (err) => {
        this.error.set(err.error?.error ?? 'Could not save. Please try again.');
        this.busy.set(false);
      },
    });
  }
}
