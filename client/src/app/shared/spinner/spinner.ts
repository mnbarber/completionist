import { Component, input } from '@angular/core';

/**
 * A little spinning ring in the rating colors, for anything that has to wait on the server.
 *   <app-spinner />                      "Loading..." on its own line
 *   <app-spinner label="Searching" />    a different message
 *   <app-spinner size="sm" [inline]="true" label="" />   just the ring, e.g. inside a button
 */
@Component({
  selector: 'app-spinner',
  templateUrl: './spinner.html',
  styleUrl: './spinner.css',
  host: {
    role: 'status',
    '[class.inline]': 'inline()',
    '[class.sm]': "size() === 'sm'",
    '[attr.aria-label]': "label() || 'Loading'",
  },
})
export class Spinner {
  readonly label = input('Loading');
  readonly size = input<'sm' | 'md'>('md');
  readonly inline = input(false);
}
