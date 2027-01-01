import { Injectable, signal } from '@angular/core';

// True while a full-screen story (like a yearly recap) is playing. Pop-ups that would
// cover it, such as "Badge unlocked!" and the rating decks, wait until it's closed.
@Injectable({ providedIn: 'root' })
export class StoryMode {
  readonly active = signal(false);
}
