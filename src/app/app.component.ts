import {CommonModule} from '@angular/common';
import {Component} from '@angular/core';
import {NavigationEnd, Router, RouterOutlet} from '@angular/router';
import {ApiStatusService} from './core/api-status.service';
import {PendingRequestsService} from './core/pending-requests.service';
import {ConfirmService} from './shared/confirm.service';
import {IconComponent} from './shared/icon.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, IconComponent],
  template: `
    <div class="progress-line" *ngIf="pending.active()" role="progressbar" aria-label="Loading"></div>
    <router-outlet />

    <div class="toast" *ngIf="status.message()" [class.error]="status.kind() === 'error'"
         [attr.role]="status.kind() === 'error' ? 'alert' : 'status'">
      <span class="toast-mark" aria-hidden="true"><sr-icon [name]="status.kind() === 'error' ? 'alert' : 'check'" /></span>
      <span>{{ status.message() }}</span>
      <button type="button" aria-label="Dismiss" (click)="status.message.set('')">×</button>
    </div>

    <div class="dialog-backdrop" *ngIf="confirm.request() as ask" (click)="confirm.answer(false)" (keydown.escape)="confirm.answer(false)">
      <div class="dialog small" [class.danger]="ask.danger" role="alertdialog" aria-modal="true"
           aria-labelledby="confirm-title" [attr.aria-describedby]="ask.message ? 'confirm-text' : null" (click)="$event.stopPropagation()">
        <div class="sheet-pad stack">
          <h2 id="confirm-title">{{ ask.title }}</h2>
          <p id="confirm-text" *ngIf="ask.message">{{ ask.message }}</p>
        </div>
        <div class="sheet-foot">
          <button class="btn" type="button" (click)="confirm.answer(false)">{{ ask.cancel || 'Keep it' }}</button>
          <button class="btn" id="confirm-ok" type="button" [ngClass]="ask.danger ? 'btn-danger solid' : 'btn-primary'"
                  (click)="confirm.answer(true)">{{ ask.confirm }}</button>
        </div>
      </div>
    </div>`
})
export class AppComponent {
  private previousPath: string | null = null;

  constructor(public pending: PendingRequestsService, public status: ApiStatusService, public confirm: ConfirmService, router: Router) {
    router.events.subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;

      const path = event.urlAfterRedirects.split(/[?#]/, 1)[0];
      if (this.previousPath !== null && path !== this.previousPath) {
        window.scrollTo({top: 0});
      }
      this.previousPath = path;
    });
  }
}
