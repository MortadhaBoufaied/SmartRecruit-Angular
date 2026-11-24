import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {Observable} from 'rxjs';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {AuthService} from '../../core/auth.service';
import {Interview} from '../../models/api.models';
import {InterviewApiService} from '../../services/interview-api.service';
import {IconComponent} from '../../shared/icon.component';
import {dateTime, dayLabel} from '../../shared/labels';
import {StatusComponent} from '../../shared/status.component';
import {ConfirmService} from '../../shared/confirm.service';
import {TipComponent} from '../../shared/tip.component';

type Panel = {id: string; kind: 'reschedule' | 'edit'} | null;

@Component({
  standalone: true,
  imports: [TipComponent, CommonModule, FormsModule, RouterLink, IconComponent, StatusComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>Interviews</h1>
          <p>{{ isRecruiter ? 'Interviews you booked with candidates. Candidates join with the meeting link you provide.' : 'Your interviews with hiring teams. Join with the meeting link at the scheduled time.' }}</p></div>
        <a class="btn" *ngIf="isRecruiter" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}"><sr-icon name="plus" />Book from pipeline</a>
      </div>

      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" (click)="load()">Try again</button></div>

      <sr-tip [key]="isRecruiter ? 'interviews-recruiter' : 'interviews-candidate'" title="How interviews work">
        <ng-container *ngIf="!isRecruiter">Join with <strong>Join meeting</strong> at the time shown. If the time doesn't suit you, use <strong>Ask for another time</strong>: the recruiter accepts it or keeps the original, and you are notified either way.</ng-container>
        <ng-container *ngIf="isRecruiter">Book an interview from a candidate in your pipeline. Candidates can ask for another time; you'll see the request here and can <strong>accept</strong> it or <strong>keep the original</strong>. Mark the interview as done when it's over.</ng-container>
      </sr-tip>

      <div class="tabs" role="tablist">
        <button role="tab" [attr.aria-selected]="view === 'upcoming'" (click)="view = 'upcoming'">Upcoming<span class="count">{{ upcoming.length }}</span></button>
        <button role="tab" [attr.aria-selected]="view === 'past'" (click)="view = 'past'">Past and cancelled<span class="count">{{ past.length }}</span></button>
      </div>

      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack"><div class="skeleton block" *ngFor="let s of [1,2]"></div></div></div>

      <section class="sheet" *ngIf="!loading && shown.length">
        <article class="day" *ngFor="let i of shown; trackBy: track">
          <div class="date-chip" [class.soon]="isSoon(i)" [class.past]="i.status !== 'SCHEDULED'" aria-hidden="true"><span>{{ i.scheduledAt | date:'EEE' }}</span><b>{{ i.scheduledAt | date:'d' }}</b><span>{{ i.scheduledAt | date:'MMM' }}</span></div>
          <div class="stack">
            <div class="row between" style="align-items:flex-start">
              <div class="stack tight">
                <h3>{{ isRecruiter ? (i.candidateName || 'Candidate') : (i.jobTitle || 'Interview') }}</h3>
                <div class="meta">
                  <span *ngIf="isRecruiter && i.jobTitle"><sr-icon name="briefcase" />{{ i.jobTitle }}</span>
                  <span><sr-icon name="clock" />{{ i.scheduledAt | date:'HH:mm' }}, {{ i.durationMinutes }} min</span>
                  <span class="badge-new" *ngIf="isSoon(i)">{{ dayLabel(i.scheduledAt) }}</span>
                </div>
              </div>
              <sr-status [value]="i.status" />
            </div>

            <blockquote class="quote" *ngIf="i.notes">{{ i.notes }}</blockquote>

            <div class="alert notice" *ngIf="i.pendingDelayRequest as d">
              <p *ngIf="isRecruiter"><strong>{{ i.candidateName || 'The candidate' }} asked to move this interview</strong> to {{ dateTime(d.proposedScheduledAt) }}.</p>
              <p *ngIf="!isRecruiter">You asked to move this interview to {{ dateTime(d.proposedScheduledAt) }}. Waiting for the recruiter.</p>
              <div class="row" *ngIf="isRecruiter" style="margin-left:auto;flex-wrap:nowrap">
                <button class="btn btn-sm btn-primary" type="button" [disabled]="busy === i.id" (click)="act(i, api.approveDelay(i.id), 'New time accepted. The candidate has been notified.')">Accept</button>
                <button class="btn btn-sm" type="button" [disabled]="busy === i.id" (click)="act(i, api.rejectDelay(i.id), 'Original time kept. The candidate has been notified.')">Keep original</button>
              </div>
            </div>

            <div class="row" *ngIf="i.status === 'SCHEDULED'">
              <a class="btn btn-primary btn-sm" [href]="i.externalMeetingUrl" target="_blank" rel="noopener"><sr-icon name="video" />Join meeting</a>
              <ng-container *ngIf="isRecruiter">
                <button class="btn btn-sm" type="button" (click)="openPanel(i, 'edit')">Change details</button>
                <button class="btn btn-sm" type="button" [disabled]="busy === i.id" (click)="act(i, api.markDone(i.id), 'Marked as completed.')" *ngIf="isPastStart(i)">Mark completed</button>
              </ng-container>
              <button class="btn btn-sm" type="button" *ngIf="!isRecruiter && !i.pendingDelayRequest" (click)="openPanel(i, 'reschedule')">Ask for another time</button>
              <button class="btn btn-sm btn-danger" type="button" [disabled]="busy === i.id" (click)="cancel(i)">Cancel interview</button>
            </div>

            <form class="well form" *ngIf="panel?.id === i.id" (ngSubmit)="submitPanel(i)">
              <ng-container *ngIf="panel?.kind === 'reschedule'">
                <label class="field"><span>Proposed date and time</span><input type="datetime-local" name="when" [(ngModel)]="form.when" required [min]="minDate"></label>
                <small class="hint">The interview keeps its current time until the recruiter accepts.</small>
              </ng-container>
              <div class="form-grid" *ngIf="panel?.kind === 'edit'">
                <label class="field"><span>Date and time</span><input type="datetime-local" name="when" [(ngModel)]="form.when" required [min]="minDate"></label>
                <label class="field"><span>Duration</span><select name="duration" [(ngModel)]="form.duration">
                  <option [ngValue]="30">30 minutes</option><option [ngValue]="45">45 minutes</option><option [ngValue]="60">1 hour</option><option [ngValue]="90">1 hour 30</option></select></label>
                <label class="field full"><span>Meeting link</span><input type="url" name="link" [(ngModel)]="form.link" required></label>
                <label class="field full"><span>Notes for the candidate</span><textarea name="notes" [(ngModel)]="form.notes" rows="3"></textarea></label>
              </div>
              <div class="row end">
                <button class="btn" type="button" (click)="panel = null">Cancel</button>
                <button class="btn btn-primary" type="submit" [disabled]="busy === i.id || !form.when">{{ panel?.kind === 'edit' ? 'Save and notify' : 'Send request' }}</button>
              </div>
            </form>
          </div>
        </article>
      </section>

      <div class="sheet empty" *ngIf="!loading && !error && !shown.length">
        <span class="empty-mark"><sr-icon name="calendar" /></span>
        <h3>{{ view === 'upcoming' ? 'No upcoming interviews' : 'Nothing here yet' }}</h3>
        <p *ngIf="view === 'upcoming'">{{ isRecruiter ? 'Book an interview from a candidate in your pipeline.' : 'When a recruiter books an interview, it appears here with the meeting link.' }}</p>
        <a class="btn btn-primary" *ngIf="isRecruiter && view === 'upcoming'" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}">Open pipeline</a>
      </div>
    </div>
  `
})
export class InterviewsComponent implements OnInit {
  readonly dateTime = dateTime;
  readonly dayLabel = dayLabel;
  /** Scheduled within the next 24 hours. */
  isSoon(i: Interview) { const t = new Date(i.scheduledAt).getTime() - Date.now(); return i.status === 'SCHEDULED' && t >= -3600000 && t < 86400000; }
  items: Interview[] = [];
  view: 'upcoming' | 'past' = 'upcoming';
  loading = true;
  error = '';
  busy = '';
  panel: Panel = null;
  form = {when: '', duration: 45, link: '', notes: ''};

  constructor(private readonly confirmer: ConfirmService, public readonly api: InterviewApiService, private readonly auth: AuthService, private readonly toast: ApiStatusService) {}

  get isRecruiter() { return this.auth.hasRole('RECRUITER'); }
  get upcoming() { return this.items.filter(i => i.status === 'SCHEDULED').sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)); }
  get past() { return this.items.filter(i => i.status !== 'SCHEDULED').sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)); }
  get shown() { return this.view === 'upcoming' ? this.upcoming : this.past; }
  get minDate() { const d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0); return toLocalInput(d.toISOString()); }
  track(_: number, i: Interview) { return i.id; }
  isPastStart(i: Interview) { return new Date(i.scheduledAt).getTime() <= Date.now(); }

  ngOnInit() { this.load(); }

  load() {
    this.loading = true; this.error = '';
    (this.isRecruiter ? this.api.recruiter() : this.api.candidate()).subscribe({
      next: items => { this.items = items; this.loading = false; if (!this.upcoming.length && this.past.length) this.view = 'past'; },
      error: error => { this.error = apiError(error, 'Your interviews could not be loaded.'); this.loading = false; }
    });
  }

  openPanel(i: Interview, kind: 'reschedule' | 'edit') {
    this.panel = {id: i.id, kind};
    this.form = {when: kind === 'edit' ? toLocalInput(i.scheduledAt) : '', duration: i.durationMinutes || 45, link: i.externalMeetingUrl, notes: i.notes ?? ''};
  }

  submitPanel(i: Interview) {
    if (!this.form.when) return;
    const when = new Date(this.form.when).toISOString();
    if (this.panel?.kind === 'reschedule') {
      this.act(i, this.api.requestDelay(i.id, when), 'Request sent. The recruiter has been notified.');
    } else {
      this.act(i, this.api.update(i.id, {scheduledAt: when, externalMeetingUrl: this.form.link.trim(), durationMinutes: this.form.duration, notes: this.form.notes}),
        'Interview updated. The candidate has been notified.');
    }
  }

  async cancel(i: Interview) {
    if (!(await this.confirmer.ask({title: 'Cancel this interview?', message: 'The other person will be notified.', confirm: 'Cancel interview', cancel: 'Keep interview', danger: true}))) return;
    this.act(i, this.isRecruiter ? this.api.cancelByRecruiter(i.id) : this.api.cancelByCandidate(i.id), 'Interview cancelled.');
  }

  act(i: Interview, request: Observable<unknown>, success: string) {
    this.busy = i.id;
    request.subscribe({
      next: () => { this.busy = ''; this.panel = null; this.toast.show(success); this.load(); },
      error: error => { this.busy = ''; this.toast.show(apiError(error, 'That change could not be saved.'), 'error'); }
    });
  }
}

/** ISO instant to the value format of <input type="datetime-local"> in the user's time zone. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
