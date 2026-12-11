import { Routes } from '@angular/router';
import { Feed } from './feed/feed';
import { Library } from './library/library';
import { People } from './people/people';
import { Profile } from './profile/profile';
import { MEDIA_TABS } from './models/completion';
import { ShowDetail } from './show-detail/show-detail';
import { Browse } from './browse/browse';
import { Details } from './details/details';
import { FollowList } from './follow-list/follow-list';
import { Stats } from './stats/stats';
import { DataImport } from './data-import/data-import';
import { PlexPage } from './plex-page/plex-page';

export const routes: Routes = [
  { path: '', component: Feed },
  { path: 'feed', redirectTo: '', pathMatch: 'full' },
  ...MEDIA_TABS.map((t) => ({
    path: t.slug,
    component: Library,
    data: { mediaType: t.type },
  })),
  { path: 'people', component: People },
  { path: 'u/:username', component: Profile },
  { path: 'u/:username/followers', component: FollowList, data: { kind: 'followers' } },
  { path: 'u/:username/following', component: FollowList, data: { kind: 'following' } },
  { path: 'shows/:completionId', component: ShowDetail },
  { path: 'details/:type/:id', component: Details },
  { path: 'browse', component: Browse },
  { path: 'stats', component: Stats },
  { path: 'import', component: DataImport },
  { path: 'plex', component: PlexPage },
  { path: '**', redirectTo: '' },
];