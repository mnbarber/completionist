import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { Toast } from '../../core/toast';

@Component({
  selector: 'app-toasts',
  templateUrl: './toasts.html',
  styleUrl: './toasts.css',
})
export class Toasts {
  protected readonly toast = inject(Toast);
  private host = viewChild.required<ElementRef<HTMLElement>>('host');

  constructor() {
    // Showing the container again moves it back to the front of the top layer, above any popup
    effect(() => {
      const count = this.toast.messages().length;
      const el = this.host().nativeElement;
      try {
        if (el.matches(':popover-open')) el.hidePopover();
        if (count > 0) el.showPopover();
      } catch {
        // Older browsers just show the messages the way they always did
      }
    });
  }
}