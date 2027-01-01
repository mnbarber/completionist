import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Spinner } from '../../shared/spinner/spinner';
import { HardcoverSync, summary } from '../../services/hardcover-sync';
import { Toast } from '../../core/toast';

@Component({
  selector: 'app-hardcover-page',
  imports: [Spinner, DatePipe],
  templateUrl: './hardcover-page.html',
  styleUrl: './hardcover-page.css',
})
export class HardcoverPage implements OnInit {
  protected readonly hc = inject(HardcoverSync);
  private toast = inject(Toast);

  protected readonly token = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly summary = summary;

  ngOnInit() {
    void this.hc.refresh();
  }

  protected async connect() {
    this.saving.set(true);
    this.error.set('');
    try {
      await this.hc.connect(this.token());
      this.token.set('');
      // Bring everything over straight away, so you can see it worked
      const r = await this.hc.run();
      if (r) this.toast.show(`Connected to Hardcover. ${capitalized(summary(r))}.`);
    } catch (err) {
      const e = err as { error?: { error?: string } };
      this.error.set(e.error?.error ?? 'Could not connect to Hardcover. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async retry() {
    await this.hc.retryUnmatched();
    await this.hc.run();
  }

  protected async disconnect() {
    if (!window.confirm('Disconnect Hardcover? Books that already came across stay in your library.')) return;
    await this.hc.disconnect();
  }
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
