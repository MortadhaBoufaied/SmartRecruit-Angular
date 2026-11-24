import {Injectable, signal} from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  /** Label of the confirming button, named after the action ("Delete role"). */
  confirm: string;
  cancel?: string;
  danger?: boolean;
}

interface ConfirmRequest extends ConfirmOptions { resolve: (value: boolean) => void; }

/** In-app replacement for window.confirm(): rendered once by AppComponent. */
@Injectable({providedIn: 'root'})
export class ConfirmService {
  readonly request = signal<ConfirmRequest | null>(null);
  private returnFocus: HTMLElement | null = null;

  ask(options: ConfirmOptions): Promise<boolean> {
    this.request()?.resolve(false);
    this.returnFocus = document.activeElement as HTMLElement | null;
    return new Promise(resolve => {
      this.request.set({...options, resolve});
      setTimeout(() => document.getElementById('confirm-ok')?.focus());
    });
  }

  answer(value: boolean) {
    const request = this.request();
    this.request.set(null);
    request?.resolve(value);
    this.returnFocus?.focus?.();
    this.returnFocus = null;
  }
}
