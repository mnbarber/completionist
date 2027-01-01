import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SITE } from '../../site-config';

export type InfoPageId = 'about' | 'faq' | 'contact' | 'privacy' | 'terms';

const TITLES: Record<InfoPageId, string> = {
  about: 'About',
  faq: 'Frequently asked questions',
  contact: 'Contact',
  privacy: 'Privacy notice',
  terms: 'Terms of use',
};

// The About, FAQ, Contact, Privacy, and Terms pages. These work while logged out too.
@Component({
  selector: 'app-info-page',
  imports: [RouterLink],
  templateUrl: './info-page.html',
  styleUrl: './info-page.css',
})
export class InfoPage {
  // From the route's data: { page: 'about' }
  readonly page = input.required<InfoPageId>();

  protected readonly site = SITE;
  protected readonly title = computed(() => TITLES[this.page()]);
  protected readonly hasSocial = !!(SITE.social.x || SITE.social.bluesky);
}
