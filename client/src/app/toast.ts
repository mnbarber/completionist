import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  message: string;
  kind: 'info' | 'error';
}

@Injectable({ providedIn: 'root' })
export class Toast {
  readonly messages = signal<ToastMessage[]>([]);
  private nextId = 1;

  show(message: string, kind: 'info' | 'error' = 'info') {
    const id = this.nextId++;
    this.messages.update((list) => [...list, { id, message, kind }]);
    setTimeout(() => this.dismiss(id), 5000);
  }

  dismiss(id: number) {
    this.messages.update((list) => list.filter((m) => m.id !== id));
  }
}