import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { PeopleApi } from '../../services/people-api';
import { BadgeWatcher } from './badge-watcher';
import { PixelBadge } from './pixel-badge';
import { StoryMode } from '../../core/story-mode';

// The "Badge unlocked!" pop-up
@Component({
  selector: 'app-badge-unlock',
  imports: [ModalDialog, PixelBadge, RouterLink],
  template: `
    <app-modal [open]="badges().length > 0 && !story.active()" label="Badge unlocked" (closed)="close()">
      <div class="modal-panel unlock">
        <p class="kicker">{{ heading() }}</p>
        <ul [class.many]="badges().length > 1">
          @for (b of badges(); track b.key; let i = $index) {
            <li [style.--i]="i">
              <app-pixel-badge
                [icon]="b.icon"
                [tier]="b.tier"
                [tiered]="b.tiered"
                [size]="badges().length > 1 ? 72 : 144"
              />
              <p class="name">
                {{ b.name }}
                @if (b.tierName) {
                  <span class="tier">{{ b.tierName }}</span>
                }
              </p>
              @if (badges().length === 1) {
                <p class="desc">{{ b.description }}</p>
              }
            </li>
          }
        </ul>
        <div class="actions">
          @if (username(); as u) {
            <a class="button ghost" [routerLink]="['/u', u, 'badges']" (click)="close()">See all badges</a>
          }
          <button type="button" (click)="close()">Nice!</button>
        </div>
      </div>
    </app-modal>
  `,
  styleUrl: './badge-unlock.css',
})
export class BadgeUnlock {
  private watcher = inject(BadgeWatcher);
  protected readonly story = inject(StoryMode);
  protected readonly username = inject(PeopleApi).username;
  protected readonly badges = this.watcher.unlocked;

  protected readonly heading = computed(() => {
    const n = this.badges().length;
    if (this.watcher.firstTime()) return n === 1 ? 'You already earned a badge!' : `You've already earned ${n} badges!`;
    return n === 1 ? 'Badge unlocked!' : `${n} badges unlocked!`;
  });

  protected close() {
    if (this.badges().length) void this.watcher.dismiss();
  }
}
