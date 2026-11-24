import {CommonModule} from '@angular/common';
import {Component, OnDestroy, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {Observable} from 'rxjs';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {AuthService} from '../../core/auth.service';
import {Interview} from '../../models/api.models';
import {InterviewApiService} from '../../services/interview-api.service';
import {IconComponent} from '../../shared/icon.component';
import {dateTime, dayLabel, icsFile, saveBlob} from '../../shared/labels';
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
          <p>{{ headline }}</p></div>
        <a class="btn" *ngIf="isRecruiter" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}"><sr-icon name="plus" />Book from pipeline</a>
      </div>

      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" (click)="load()">Try again</button></div>

      <sr-tip [key]="isRecruiter ? 'interviews-recruiter' : 'interviews-candidate'" title="How interviews work">
        <ng-container *ngIf="!isRecruiter">The room opens {{ opensBefore }} minutes before the start: press <strong>Join the interview</strong>, check your camera and microphone, and go in. If the time doesn't suit you, use <strong>Ask for another time</strong>; the recruiter accepts it or keeps the original.</ng-container>
        <ng-container *ngIf="isRecruiter">Book interviews from a candidate in your pipeline. At the time, press <strong>Join the interview</strong>: you and the candidate meet in SmartRecruit's video room, with chat and screen sharing. Mark the interview as done afterwards.</ng-container>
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
                  <span><sr-icon name="clock" />{{ i.scheduledAt | date:'HH:mm' }} – {{ endOf(i) | date:'HH:mm' }} ({{ i.durationMinutes }} min)</span>
                  <span *ngIf="i.status === 'SCHEDULED'"><sr-icon name="video" />SmartRecruit video room</span>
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

            <div class="join-strip" *ngIf="i.status === 'SCHEDULED'" [class.open]="roomOpen(i)">
              <div class="grow">
                <strong>{{ roomOpen(i) ? 'The room is open' : roomClosed(i) ? 'The room has closed' : 'The room opens ' + opensLabel(i) }}</strong>
                <small>{{ roomOpen(i) ? 'Join now: ' + (isRecruiter ? (i.candidateName || 'the candidate') : 'the recruiter') + ' sees you when they arrive.' : roomClosed(i) ? (isRecruiter ? 'Reschedule it or mark it as done.' : 'Ask the recruiter for a new time.') : 'You can test your camera and microphone before.' }}</small>
              </div>
              <a class="btn btn-sm" [class.btn-sun]="roomOpen(i)" *ngIf="!roomClosed(i)" [routerLink]="['/interviews', i.id, 'room']"><sr-icon name="video" />{{ roomOpen(i) ? 'Join the interview' : 'Test camera & mic' }}</a>
            </div>

            <div class="row" *ngIf="i.status === 'SCHEDULED'">
              <button class="btn btn-sm btn-quiet" type="button" (click)="addToCalendar(i)"><sr-icon name="calendar" />Add to my calendar</button>
              <a class="btn btn-sm btn-quiet" *ngIf="i.externalMeetingUrl" [href]="i.externalMeetingUrl" target="_blank" rel="noopener"><sr-icon name="external" />Outside link</a>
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
                <label class="field full"><span>Outside meeting link <span class="hint">optional</span></span><input type="url" name="link" [(ngModel)]="form.link" placeholder="Leave empty to meet in SmartRecruit">
                  <small class="hint">Interviews take place in SmartRecruit's video room. Add a Zoom, Meet, Teams or Webex link only if you prefer it.</small></label>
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
        <p *ngIf="view === 'upcoming'">{{ isRecruiter ? 'Book an interview from a candidate in your pipeline.' : 'When a recruiter invites you, the interview appears here with a button to join it.' }}</p>
        <a class="btn btn-primary" *ngIf="isRecruiter && view === 'upcoming'" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}">Open pipeline</a>
      </div>
    </div>
  `
})
export class InterviewsComponent implements OnInit, OnDestroy {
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
  get headline() {
    return this.isRecruiter ? "Interviews you booked with candidates. They take place here, in SmartRecruit's video room."
      : "Your interviews with hiring teams. They take place here, in SmartRecruit's video room: there is nothing to install.";
  }
  get upcoming() { return this.items.filter(i => i.status === 'SCHEDULED').sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)); }
  get past() { return this.items.filter(i => i.status !== 'SCHEDULED').sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)); }
  get shown() { return this.view === 'upcoming' ? this.upcoming : this.past; }
  get minDate() { const d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0); return toLocalInput(d.toISOString()); }
  track(_: number, i: Interview) { return i.id; }
  isPastStart(i: Interview) { return new Date(i.scheduledAt).getTime() <= Date.now(); }

  /** Room opening hours; the backend sends the real values. */
  opensBefore = 60;
  closesAfter = 120;
  now = Date.now();
  endOf(i: Interview) { return new Date(new Date(i.scheduledAt).getTime() + i.durationMinutes * 60000); }
  roomOpen(i: Interview) { const t = new Date(i.scheduledAt).getTime(); return this.now >= t - this.opensBefore * 60000 && !this.roomClosed(i); }
  roomClosed(i: Interview) { return this.now > this.endOf(i).getTime() + this.closesAfter * 60000; }
  opensLabel(i: Interview) {
    const opens = new Date(new Date(i.scheduledAt).getTime() - this.opensBefore * 60000);
    const minutes = Math.round((opens.getTime() - this.now) / 60000);
    if (minutes < 60) return `in ${Math.max(1, minutes)} min`;
    const day = dayLabel(opens.toISOString());
    return `${day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : 'on ' + day} at ${opens.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'})}`;
  }

  addToCalendar(i: Interview) {
    const title = this.isRecruiter ? `Interview with ${i.candidateName || 'a candidate'}` : `Interview: ${i.jobTitle || 'SmartRecruit'}`;
    saveBlob(icsFile(title, new Date(i.scheduledAt), this.endOf(i), `${location.origin}/interviews/${i.id}/room`, i.notes), 'smartrecruit-interview.ics');
  }

  private clock?: ReturnType<typeof setInterval>;

  ngOnInit() {
    this.load();
    this.api.rtcConfig().subscribe({next: c => { this.opensBefore = c.opensMinutesBefore ?? 60; this.closesAfter = c.closesMinutesAfter ?? 120; }, error: () => undefined});
    this.clock = setInterval(() => this.now = Date.now(), 30000);
  }

  ngOnDestroy() { clearInterval(this.clock); }

  load() {
    this.loading = true; this.error = '';
    (this.isRecruiter ? this.api.recruiter() : this.api.candidate()).subscribe({
      next: items => { this.items = items; this.loading = false; if (!this.upcoming.length && this.past.length) this.view = 'past'; },
      error: error => { this.error = apiError(error, 'Your interviews could not be loaded.'); this.loading = false; }
    });
  }

  openPanel(i: Interview, kind: 'reschedule' | 'edit') {
    this.panel = {id: i.id, kind};
    this.form = {when: kind === 'edit' ? toLocalInput(i.scheduledAt) : '', duration: i.durationMinutes || 45, link: i.externalMeetingUrl ?? '', notes: i.notes ?? ''};
  }

  submitPanel(i: Interview) {
    if (!this.form.when) return;
    const when = new Date(this.form.when).toISOString();
    if (this.panel?.kind === 'reschedule') {
      this.act(i, this.api.requestDelay(i.id, when), 'Request sent. The recruiter has been notified.');
    } else {
      this.act(i, this.api.update(i.id, {scheduledAt: when, externalMeetingUrl: this.form.link.trim() || null, durationMinutes: this.form.duration, notes: this.form.notes}),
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
