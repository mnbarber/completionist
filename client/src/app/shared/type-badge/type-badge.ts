import { Component, computed, input } from '@angular/core';
import { MediaType, typeLabel } from '../../models/completion';

// A little icon for the corner of a poster, so mixed rows show what each thing is.
// The poster's box needs position: relative for it to sit in the corner.
@Component({
  selector: 'app-type-badge',
  templateUrl: './type-badge.html',
  styleUrl: './type-badge.css',
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[attr.title]': 'label()',
  },
})
export class TypeBadge {
  readonly type = input.required<MediaType>();
  protected readonly label = computed(() => typeLabel(this.type()));
}
