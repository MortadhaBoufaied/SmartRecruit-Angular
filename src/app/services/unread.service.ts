import {Injectable, signal} from '@angular/core';
import {NotificationApiService} from './notification-api.service';

/** One shared unread count for the bell, the sidebar badge and the notifications page. */
@Injectable({providedIn: 'root'})
export class UnreadService {
  readonly count = signal(0);
  constructor(private readonly api: NotificationApiService) {}

  refresh() {
    this.api.unreadCount().subscribe({next: r => this.count.set(r.unread), error: () => undefined});
  }

  set(value: number) { this.count.set(Math.max(0, value)); }
}
