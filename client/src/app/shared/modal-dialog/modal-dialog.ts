import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-modal',
  templateUrl: './modal-dialog.html',
  styleUrl: './modal-dialog.css',
})
export class ModalDialog {
  open = input(false);
  label = input('Dialog');
  closed = output<void>();

  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    // Open and close the native dialog to match the `open` input
    effect(() => {
      const dlg = this.dialog().nativeElement;
      const wanted = this.open();
      if (wanted && !dlg.open) dlg.showModal?.();
      else if (!wanted && dlg.open) dlg.close?.();
    });
  }

  // A click on the dimmed area outside the content closes it
  protected onClick(event: MouseEvent) {
    const dlg = this.dialog().nativeElement;
    if (event.target === dlg) dlg.close();
  }
}