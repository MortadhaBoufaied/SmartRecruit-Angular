import {Injectable, signal} from '@angular/core';
import {JwtPayload} from '../models/api.models';

/** Holds the access token in a signal so every computed() (sidebar, role checks) refreshes on sign-in / sign-out. */
@Injectable({providedIn: 'root'})
export class TokenStorageService {
  private readonly key = 'smartrecruit.access_token';
  private readonly current = signal<string | null>(this.read());

  get token() { return this.current(); }
  set(token: string) { try { sessionStorage.setItem(this.key, token); } catch { /* storage disabled */ } this.current.set(token); }
  clear() { try { sessionStorage.removeItem(this.key); } catch { /* storage disabled */ } this.current.set(null); }

  payload(): JwtPayload | null {
    try {
      const t = this.token; if (!t) return null;
      let part = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      part += '='.repeat((4 - part.length % 4) % 4);
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), c => c.charCodeAt(0))));
    } catch { return null; }
  }
  get expired() { const e = this.payload()?.exp; return !e || Date.now() >= e * 1000; }
  get roles() { return this.payload()?.roles ?? []; }

  private read() { try { return sessionStorage.getItem(this.key); } catch { return null; } }
}
