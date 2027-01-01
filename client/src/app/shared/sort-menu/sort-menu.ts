import { Component, computed, input, model } from '@angular/core';
import { NATURAL_DIR, SortKey, SortOption, SortState } from '../../models/sort';

// A "Sort by" dropdown plus a button to flip the order
@Component({
  selector: 'app-sort-menu',
  templateUrl: './sort-menu.html',
  styleUrl: './sort-menu.css',
})
export class SortMenu {
  readonly options = input.required<SortOption[]>();
  readonly state = model.required<SortState>();

  // Picking a new sort starts it the natural way round (best rated first, A to Z)
  protected pick(key: string) {
    const k = key as SortKey;
    this.state.set({ key: k, dir: NATURAL_DIR[k] });
  }

  protected flip() {
    this.state.update((s) => ({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' }));
  }

  // Says what the flip button will do next, in words that fit the sort
  protected readonly flipLabel = computed(() => {
    const { key, dir } = this.state();
    const reversed = dir !== NATURAL_DIR[key];
    switch (key) {
      case 'title':
        return reversed ? 'Sort A to Z' : 'Sort Z to A';
      case 'release':
        return reversed ? 'Newest first' : 'Oldest first';
      case 'default':
        return 'Reverse order';
      default:
        return reversed ? 'Highest first' : 'Lowest first';
    }
  });

  protected readonly reversed = computed(() => {
    const { key, dir } = this.state();
    return dir !== NATURAL_DIR[key];
  });
}
