import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BadgesApi } from '../../services/badges-api';
import { Badge } from '../../models/badge';
import { PixelBadge } from './pixel-badge';

// The row of earned badges on a profile, newest first
@Component({
  selector: 'app-badge-shelf',
  imports: [RouterLink, PixelBadge],
  template: `
    @if (earned().length) {
      <section class="shelf">
        <h3>
          Badges <span class="count">{{ earned().length }} of {{ all().length }}</span>
          <a [routerLink]="['/u', username(), 'badges']">See all</a>
        </h3>
        <ul>
          @for (b of earned(); track b.key) {
            <li>
              <a [routerLink]="['/u', username(), 'badges']" [title]="tip(b)">
                <app-pixel-badge [icon]="b.icon" [tier]="b.tier" [tiered]="b.tiered" [size]="54" />
              </a>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .shelf {
      margin: 1.5rem 0 2rem;
    }
    h3 {
      display: flex;
      align-items: baseline;
      gap: 0.6rem;
      margin: 0 0 0.8rem;
      padding-bottom: 0.4rem;
      border-bottom: 1px solid var(--border);
      font-size: 0.78rem;
      font-weight: 400;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    .count {
      letter-spacing: normal;
      text-transform: none;
    }
    h3 a {
      margin-left: auto;
      color: var(--primary);
      text-decoration: none;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li a {
      display: block;
      transition: transform 0.12s steps(2);
    }
    li a:hover {
      transform: translateY(-3px);
    }
  `,
})
export class BadgeShelf {
  private api = inject(BadgesApi);
  readonly username = input.required<string>();

  protected readonly all = signal<Badge[]>([]);
  protected readonly earned = computed(() =>
    this.all()
      .filter((b) => b.tier > 0)
      .sort((a, b) => String(b.earnedAt).localeCompare(String(a.earnedAt)) || b.tier - a.tier)
  );

  constructor() {
    effect((onCleanup) => {
      this.all.set([]);
      // Badges are a nice extra, so a failure just leaves the shelf off the page
      const sub = this.api.forUser(this.username()).subscribe({ next: (r) => this.all.set(r.badges), error: () => {} });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected tip(b: Badge) {
    return `${b.name}${b.tierName ? ` (${b.tierName})` : ''}: ${b.description}`;
  }
}
