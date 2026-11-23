import {CommonModule} from '@angular/common';
import {Component} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {ApiStatusService} from './core/api-status.service';
import {PendingRequestsService} from './core/pending-requests.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="progress-line" *ngIf="pending.active()" role="progressbar" aria-label="Loading"></div>
    <router-outlet />
    <div class="toast" *ngIf="status.message()" [class.error]="status.kind() === 'error'"
         [attr.role]="status.kind() === 'error' ? 'alert' : 'status'">
      <span>{{ status.message() }}</span>
      <button type="button" aria-label="Dismiss" (click)="status.message.set('')">×</button>
    </div>`
})
export class AppComponent {
  constructor(public pending: PendingRequestsService, public status: ApiStatusService) {}
}
