import {Injectable, signal} from '@angular/core';

/** Remembers, per browser and per account, which help the person has already seen. */
@Injectable({providedIn: 'root'})
export class GuideService {
  /** The welcome guide is showing. */
  readonly open = signal(false);
  readonly step = signal(0);
  private account = '';

  /** Opens the guide once for an account that has never seen it on this browser. */
  maybeShowFirstTime(account: string) {
    this.account = account;
    if (!account || this.seen('guide')) return;
    this.show();
  }

  show() {
    this.step.set(0);
    this.open.set(true);
    setTimeout(() => document.getElementById('guide-next')?.focus(), 50);
  }

  close() {
    this.open.set(false);
    this.remember('guide');
  }

  /** Page tips: dismissed once, gone for good on this browser. */
  tipHidden(key: string) { return this.seen('tip.' + key); }
  hideTip(key: string) { this.remember('tip.' + key); }

  private storageKey(what: string) { return `smartrecruit.help.${this.account || 'anonymous'}.${what}`; }
  private seen(what: string) {
    try { return localStorage.getItem(this.storageKey(what)) === '1'; } catch { return true; }
  }
  private remember(what: string) {
    try { localStorage.setItem(this.storageKey(what), '1'); } catch { /* storage disabled: nothing to remember */ }
  }

  /** Called on sign-in so tips follow the account, not the previous person on this browser. */
  useAccount(account: string) { this.account = account; }
}
