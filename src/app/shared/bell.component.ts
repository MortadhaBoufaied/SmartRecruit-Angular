import {NgFor, NgIf} from '@angular/common';
import {Component, ElementRef, HostListener, OnDestroy, OnInit} from '@angular/core';
import {NavigationEnd, Router, RouterLink} from '@angular/router';
import {filter, Subscription} from 'rxjs';
import {Notification} from '../models/api.models';
import {NotificationApiService} from '../services/notification-api.service';
import {UnreadService} from '../services/unread.service';
import {IconComponent} from './icon.component';
import {ago, noteIcon, noteTone} from './labels';

/** The bell in the top bar: a quick look at the latest notifications without leaving the page. */
@Component({
  selector: 'sr-bell',
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, IconComponent],
  template: `
    <button class="btn btn-quiet icon-btn bell" type="button" (click)="toggle()" aria-haspopup="dialog"
            [attr.aria-expanded]="open" aria-controls="bell-panel"
            [attr.aria-label]="unread.count() ? unread.count() + ' unread notifications' : 'Notifications'">
      <sr-icon name="bell" /><span class="bell-dot" *ngIf="unread.count()"></span>
    </button>
    <section class="bell-panel" id="bell-panel" role="dialog" aria-label="Latest notifications" *ngIf="open">
      <header class="bell-head">
        <strong>Notifications</strong>
        <span class="count-pill sun" *ngIf="unread.count()">{{ unread.count() }} new</span>
        <span class="grow"></span>
        <button class="link-btn small" type="button" *ngIf="unread.count()" (click)="readAll()">Mark all as read</button>
      </header>
      <div class="bell-list">
        <div class="bell-empty" *ngIf="loading"><div class="skeleton line" *ngFor="let s of [1,2,3]"></div></div>
        <button type="button" class="bell-item" *ngFor="let n of items" [class.unread]="!n.read" (click)="openItem(n)">
          <span class="logo md" aria-hidden="true" [attr.data-tone]="tone(n)"><sr-icon [name]="icon(n)" /></span>
          <span class="bell-copy"><strong>{{ n.title }}</strong><span>{{ n.message }}</span><small>{{ ago(n.createdAt) }}</small></span>
        </button>
        <p class="bell-empty" *ngIf="!loading && !items.length">Nothing yet. We'll tell you here when an application or interview changes.</p>
      </div>
      <a class="bell-foot" routerLink="/notifications" (click)="open = false">See all notifications</a>
    </section>`
})
export class BellComponent implements OnInit, OnDestroy {
  open = false;
  loading = false;
  items: Notification[] = [];
  readonly ago = ago;
  private poll?: ReturnType<typeof setInterval>;
  private routes?: Subscription;

  constructor(public readonly unread: UnreadService, private readonly api: NotificationApiService,
              private readonly router: Router, private readonly host: ElementRef<HTMLElement>) {}

  icon(n: Notification) { return noteIcon(n.type); }
  tone(n: Notification) { return noteTone(n.type); }

  ngOnInit() {
    // the shell refreshes the count on every page change; new notifications show up without a reload, but only while the tab is visible
    this.poll = setInterval(() => { if (document.visibilityState === 'visible') this.unread.refresh(); }, 60000);
    this.routes = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.open = false);
  }

  ngOnDestroy() { clearInterval(this.poll); this.routes?.unsubscribe(); }

  toggle() {
    this.open = !this.open;
    if (!this.open) return;
    this.loading = true;
    this.api.list().subscribe({
      next: items => { this.items = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6); this.loading = false; },
      error: () => { this.items = []; this.loading = false; }
    });
  }

  openItem(n: Notification) {
    if (!n.read) {
      this.api.read(n.id).subscribe({next: () => this.unread.set(this.unread.count() - 1), error: () => undefined});
      n.read = true;
    }
    this.open = false;
    void this.router.navigateByUrl(n.link || '/notifications');
  }

  readAll() {
    const ids = this.items.filter(n => !n.read).map(n => n.id);
    this.api.list(false).subscribe({
      next: unread => this.api.readAll(unread.map(n => n.id)).subscribe({next: () => { this.unread.set(0); this.items.forEach(n => n.read = true); }}),
      error: () => this.api.readAll(ids).subscribe({next: () => this.unread.refresh()})
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (this.open && !this.host.nativeElement.contains(event.target as Node)) this.open = false;
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (!this.open) return;
    this.open = false;
    this.host.nativeElement.querySelector<HTMLElement>('.bell')?.focus();
  }
}
