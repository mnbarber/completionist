import { Component, computed, input } from '@angular/core';
import { Progress } from '../../models/collection';

// Small sets get one chunky pixel block per item; big ones get a smooth bar
const MAX_BLOCKS = 16;

@Component({
  selector: 'app-progress-bar',
  templateUrl: './progress-bar.html',
  styleUrl: './progress-bar.css',
  host: { '[class.small]': "size() === 'sm'", '[class.complete]': 'progress().complete' },
})
export class ProgressBar {
  readonly progress = input.required<Progress>();
  readonly verb = input('seen'); // "4 of 8 seen"
  readonly size = input<'sm' | 'md'>('md');

  protected readonly blocks = computed(() => {
    const { done, total } = this.progress();
    return total <= MAX_BLOCKS ? Array.from({ length: total }, (_, i) => i < done) : null;
  });
}
