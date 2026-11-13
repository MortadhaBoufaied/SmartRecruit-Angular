import {HttpClient, HttpParams} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {forkJoin, map, Observable, of} from 'rxjs';
import {environment} from '../../environments/environment';
import {Notification} from '../models/api.models';

@Injectable({providedIn: 'root'})
export class NotificationApiService {
  private readonly api = `${environment.apiBaseUrl}/notifications`;
  constructor(private readonly http: HttpClient) {}

  /**
   * GET /api/v1/notifications?read=<true|false>
   * Returns a flat list (the backend does not paginate yet).
   */
  list(readFilter?: boolean): Observable<Notification[]> {
    let params = new HttpParams();
    if (readFilter !== undefined) params = params.set('read', String(readFilter));
    return this.http.get<Notification[]>(this.api, {params}).pipe(
      map(items => items.map(mapNotification))
    );
  }

  read(id: string) {
    return this.http.patch<Notification>(`${this.api}/${id}/read`, null).pipe(map(mapNotification));
  }

  unread(id: string) {
    return this.http.patch<Notification>(`${this.api}/${id}/unread`, null).pipe(map(mapNotification));
  }

  /** The backend returns `{ unreadCount }`; we normalise to `{ unread }` for callers. */
  unreadCount(): Observable<{unread: number}> {
    return this.http.get<{unreadCount: number; unread?: number}>(`${this.api}/unread-count`).pipe(
      map(r => ({unread: r.unreadCount ?? r.unread ?? 0}))
    );
  }

  /**
   * No server-side bulk "mark all" yet, so we fan out one PATCH per unread id.
   * Callers pass the ids they currently see unread.
   */
  readAll(unreadIds: string[] = []): Observable<unknown> {
    if (!unreadIds.length) return of({updated: 0});
    return forkJoin(unreadIds.map(id => this.http.patch<Notification>(`${this.api}/${id}/read`, null)));
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.api}/${id}`);
  }
}

/** Keep legacy `content` field alive for older templates while the server speaks `message`. */
function mapNotification(n: Notification): Notification {
  return {...n, content: n.content ?? n.message};
}
