import { Component, OnDestroy, effect, input, signal } from '@angular/core';

// A number that counts up from zero when it appears
@Component({
  selector: 'app-count-up',
  template: '{{ shown() }}',
})
export class CountUp implements OnDestroy {
  readonly value = input.required<number>();
  readonly duration = input(1400);
  readonly decimals = input(0);

  protected readonly shown = signal('0');
  private frame = 0;

  constructor() {
    effect(() => {
      const target = this.value();
      const decimals = this.decimals();
      const format = (n: number) =>
        n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

      cancelAnimationFrame(this.frame);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.shown.set(format(target));
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / this.duration());
        const eased = 1 - Math.pow(1 - t, 3);
        this.shown.set(format(target * eased));
        if (t < 1) this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
  }
}
