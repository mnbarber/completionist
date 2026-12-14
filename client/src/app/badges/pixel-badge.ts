import { Component, computed, input } from '@angular/core';
import { SIZE, badgeRuns } from './pixel-art';

// One badge, drawn as crisp pixel art at any size
@Component({
  selector: 'app-pixel-badge',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.viewBox]="'0 0 ' + grid + ' ' + grid"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      @for (r of runs(); track $index) {
        <svg:rect [attr.x]="r.x" [attr.y]="r.y" [attr.width]="r.w" height="1" [attr.fill]="r.fill" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
    :host(.locked) svg {
      filter: grayscale(1) brightness(0.75);
      opacity: 0.4;
    }
  `,
  host: { '[class.locked]': 'locked()' },
})
export class PixelBadge {
  readonly icon = input.required<string>();
  readonly tier = input(0);
  readonly tiered = input(false);
  readonly locked = input(false);
  readonly size = input(54); // pixels on screen; multiples of 18 stay the sharpest

  protected readonly grid = SIZE;
  protected readonly runs = computed(() =>
    badgeRuns(this.icon(), this.locked() ? 0 : this.tier(), this.tiered() && !this.locked())
  );
}
