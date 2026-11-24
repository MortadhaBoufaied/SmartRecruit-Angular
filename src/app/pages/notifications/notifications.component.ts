import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {Router} from '@angular/router';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {Notification} from '../../models/api.models';
import {NotificationApiService} from '../../services/notification-api.service';
import {IconComponent} from '../../shared/icon.component';
import {ago} from '../../shared/labels';

const ICONS: Record<string, string> = {
  APPLICATION_UPDATE: 'inbox', INTERVIEW_SCHEDULED: 'calendar', SUBSCRIPTION_UPDATE: 'card', RECRUITMENT_ALERT: 'briefcase', SYSTEM_ALERT: 'shield'
};

@Component({
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <div class="page narrow">
      <div class="page-head">
        <div><h1>Notifications</h1><p>Updates on applications, interviews and your plan.</p></div>
        <button class="btn" type="button" *ngIf="unreadCount" (click)="readAll()" [disabled]="busy === 'all'"><sr-icon name="check" />Mark all as read</button>
      </div>
      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" (click)="load()">Try again</button></div>

      <div class="tabs" role="tablist">
        <button role="tab" [attr.aria-selected]="!unreadOnly" (click)="unreadOnly = false">All<span class="count">{{ items.length }}</span></button>
        <button role="tab" [attr.aria-selected]="unreadOnly" (click)="unreadOnly = true">Unread<span class="count">{{ unreadCount }}</span></button>
      </div>

      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack"><div class="skeleton line" *ngFor="let s of [1,2,3,4]"></div></div></div>

      <section class="sheet" *ngIf="!loading && shown.length">
        <ng-container *ngFor="let group of groups">
        <h2 class="list-group-label">{{ group.label }}</h2>
        <div class="list">
          <div class="item" *ngFor="let n of group.items; trackBy: track" [class.unread]="!n.read" style="align-items:flex-start">
            <span class="logo md" style="flex:none" aria-hidden="true" [attr.data-tone]="tone(n)"><sr-icon [name]="icon(n)" /></span>
            <div class="item-main">
              <h3>{{ n.title }}</h3>
              <p>{{ n.message }}</p>
              <small>{{ ago(n.createdAt) }}</small>
            </div>
            <div class="row" style="flex-wrap:nowrap">
              <button class="btn btn-sm" type="button" *ngIf="n.link" (click)="open(n)">Open</button>
              <button class="btn btn-quiet btn-sm" type="button" (click)="toggle(n)" [disabled]="busy === n.id">{{ n.read ? 'Mark unread' : 'Mark read' }}</button>
              <button class="btn btn-quiet btn-sm icon-btn" type="button" (click)="remove(n)" [disabled]="busy === n.id" title="Delete"><sr-icon name="trash" /><span class="sr-only">Delete</span></button>
            </div>
          </div>
        </div>
        </ng-container>
      </section>

      <div class="sheet empty" *ngIf="!loading && !error && !shown.length">
        <span class="empty-mark"><sr-icon name="bell" /></span>
        <h3>{{ unreadOnly ? 'You have read everything' : 'No notifications yet' }}</h3>
        <p>We let you know here when something changes on your applications or interviews.</p>
      </div>
    </div>
  `
})
export class NotificationsComponent implements OnInit {
  readonly ago = ago;
  items: Notification[] = [];
  unreadOnly = false;
  loading = true;
  busy = '';
  error = '';

  constructor(private readonly api: NotificationApiService, private readonly toast: ApiStatusService, private readonly router: Router) {}

  get unreadCount() { return this.items.filter(n => !n.read).length; }
  get shown() { return this.unreadOnly ? this.items.filter(n => !n.read) : this.items; }
  track(_: number, n: Notification) { return n.id; }
  /** Today, Yesterday, This week, Earlier. */
  get groups() {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const day = 86400000;
    const label = (iso: string) => {
      const t = new Date(iso).getTime();
      return t >= start.getTime() ? 'Today' : t >= start.getTime() - day ? 'Yesterday' : t >= start.getTime() - 6 * day ? 'This week' : 'Earlier';
    };
    const groups: {label: string; items: Notification[]}[] = [];
    for (const n of this.shown) {
      const name = label(n.createdAt);
      const group = groups.find(g => g.label === name);
      if (group) group.items.push(n); else groups.push({label: name, items: [n]});
    }
    return groups;
  }

  icon(n: Notification) { return ICONS[n.type] ?? 'bell'; }
  /** Colour by subject: applications blue, interviews plum, billing saffron, everything else soft blue. */
  tone(n: Notification) { return ({inbox: 0, calendar: 4, card: 1, check: 2} as Record<string, number>)[this.icon(n)] ?? 3; }

  ngOnInit() { this.load(); }

  load() {
    this.loading = true; this.error = '';
    this.api.list().subscribe({
      next: items => { this.items = items; this.loading = false; },
      error: error => { this.error = apiError(error, 'Your notifications could not be loaded.'); this.loading = false; }
    });
  }

  toggle(n: Notification) {
    this.busy = n.id;
    (n.read ? this.api.unread(n.id) : this.api.read(n.id)).subscribe({
      next: updated => { Object.assign(n, updated); this.busy = ''; },
      error: error => { this.busy = ''; this.toast.show(apiError(error, 'The notification could not be updated.'), 'error'); }
    });
  }

  open(n: Notification) {
    if (!n.read) this.api.read(n.id).subscribe({next: updated => Object.assign(n, updated), error: () => undefined});
    if (n.link) void this.router.navigateByUrl(n.link);
  }

  readAll() {
    this.busy = 'all';
    this.api.readAll(this.items.filter(n => !n.read).map(n => n.id)).subscribe({
      next: () => { this.items.forEach(n => n.read = true); this.busy = ''; },
      error: error => { this.busy = ''; this.toast.show(apiError(error, 'Some notifications could not be updated.'), 'error'); this.load(); }
    });
  }

  remove(n: Notification) {
    this.busy = n.id;
    this.api.delete(n.id).subscribe({
      next: () => { this.items = this.items.filter(item => item.id !== n.id); this.busy = ''; },
      error: error => { this.busy = ''; this.toast.show(apiError(error, 'The notification could not be deleted.'), 'error'); }
    });
  }
}
