import { Injectable } from '@angular/core';

// Wait this long before showing, so sweeping the mouse across a row doesn't flicker
const SHOW_DELAY = 350;
// Once one is showing, moving to a neighbor shows the next one right away
const SWITCH_WINDOW = 300;
const GAP = 8; // space between the element and the bubble
const EDGE = 8; // keep this far from the window's edges

/**
 * Replaces the browser's plain title tooltips with a themed bubble, across the whole app.
 * Any element with a title attribute gets it; nothing else needs to change.
 *
 * While you hover, the title is moved aside (so the browser's own tooltip doesn't
 * appear too) and put back when you leave, so screen readers still have it.
 */
@Injectable({ providedIn: 'root' })
export class Tooltips {
  private bubble?: HTMLDivElement;
  private target: HTMLElement | null = null;
  private text = '';
  private timer?: ReturnType<typeof setTimeout>;
  private lastHidden = 0;
  private started = false;

  start() {
    if (this.started) return;
    this.started = true;

    this.bubble = document.createElement('div');
    this.bubble.className = 'tip';
    this.bubble.setAttribute('role', 'tooltip');
    this.bubble.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.bubble);

    document.addEventListener('pointerover', (e) => this.onOver(e), true);
    document.addEventListener('pointerout', (e) => this.onOut(e), true);
    document.addEventListener('pointerdown', () => this.hide(), true);
    document.addEventListener('keydown', (e) => e.key === 'Escape' && this.hide(), true);
    window.addEventListener('scroll', () => this.hide(), true);
    window.addEventListener('blur', () => this.hide());
  }

  private onOver(e: PointerEvent) {
    // Touch screens tap rather than hover; a bubble would just get in the way
    if (e.pointerType === 'touch') return;

    const el = (e.target as Element | null)?.closest<HTMLElement>('[title], [data-tip]');
    if (!el || el === this.target) return;
    this.hide();

    const text = (el.getAttribute('title') ?? el.dataset['tip'] ?? '').trim();
    if (!text) return;

    // Hide the browser's own tooltip while ours is in charge
    if (el.hasAttribute('title')) {
      el.dataset['tip'] = text;
      el.removeAttribute('title');
    }
    this.target = el;
    this.text = text;

    const quick = Date.now() - this.lastHidden < SWITCH_WINDOW;
    this.timer = setTimeout(() => this.show(), quick ? 0 : SHOW_DELAY);
  }

  private onOut(e: PointerEvent) {
    if (!this.target) return;
    // Still inside the same element (moving between its children)
    const next = e.relatedTarget as Node | null;
    if (next && this.target.contains(next)) return;
    this.hide();
  }

  private show() {
    const el = this.target;
    const bubble = this.bubble;
    if (!el || !bubble || !el.isConnected) return;

    bubble.textContent = this.text;
    bubble.classList.remove('below', 'on');
    bubble.style.left = '0px';
    bubble.style.top = '0px';

    const box = el.getBoundingClientRect();
    // offset sizes ignore the shrunken starting scale, so this is the bubble's real size
    const tip = { width: bubble.offsetWidth, height: bubble.offsetHeight };

    // Above the element if there's room, otherwise below it
    const below = box.top - tip.height - GAP < EDGE;
    const top = below ? box.bottom + GAP : box.top - tip.height - GAP;
    const centered = box.left + box.width / 2 - tip.width / 2;
    const left = Math.min(Math.max(centered, EDGE), window.innerWidth - tip.width - EDGE);

    // The little tail keeps pointing at the element even when the bubble is nudged sideways
    const tail = Math.min(Math.max(box.left + box.width / 2 - left, 12), tip.width - 12);

    bubble.style.left = `${left + window.scrollX}px`;
    bubble.style.top = `${top + window.scrollY}px`;
    bubble.style.setProperty('--tail', `${tail}px`);
    bubble.classList.toggle('below', below);
    // Next frame, so the pop-in animation starts from the new spot
    requestAnimationFrame(() => bubble.classList.add('on'));
  }

  private hide() {
    clearTimeout(this.timer);
    if (this.bubble?.classList.contains('on')) this.lastHidden = Date.now();
    this.bubble?.classList.remove('on');

    // Give the title back, unless Angular has set a new one in the meantime
    const el = this.target;
    if (el && !el.hasAttribute('title') && el.dataset['tip']) {
      el.setAttribute('title', el.dataset['tip']);
      delete el.dataset['tip'];
    }
    this.target = null;
  }
}
