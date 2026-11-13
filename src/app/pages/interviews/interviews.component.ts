import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { Application, Interview } from '../../models/api.models';
import { InterviewApiService } from '../../services/interview-api.service';
import { RecruitmentApiService } from '../../services/recruitment-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="page-intro"><span class="page-kicker">INTERVIEWS</span>
      <h1>{{isRecruiter ? 'Plan the next conversation.' : 'Your upcoming interviews.'}}</h1>
      <p>{{isRecruiter ? 'Pick an application, choose a time and share a meeting link. The candidate is notified automatically.' : 'Every interview a hiring team schedules with you appears here, with its meeting link.'}}</p></div>

    <div class="auth-message success" role="status" *ngIf="message">{{message}}</div>
    <div class="alert-error" role="alert" *ngIf="error"><span>{{error}}</span><button class="secondary" type="button" (click)="load()">Try again</button></div>

    <div class="split interview-layout" [class.single]="!isRecruiter">
      <form *ngIf="isRecruiter" class="panel form-stack" [formGroup]="form" (ngSubmit)="create()">
        <div><span class="eyebrow">NEW INTERVIEW</span><h2>Schedule an interview</h2></div>
        <label>Application
          <select formControlName="applicationId">
            <option value="">Choose a candidate application</option>
            <option *ngFor="let a of schedulable" [value]="a.id">{{a.candidateName || ('Candidate ' + a.candidateId.slice(0,8))}} — {{a.jobTitle || 'Role'}}</option>
          </select>
        </label>
        <p class="input-hint" *ngIf="!loadingApplications && !schedulable.length">No open applications yet. Applications for your published roles appear here. <a routerLink="/recruiter">Open recruiter workspace</a></p>
        <div class="grid2">
          <label>Date and time<input type="datetime-local" formControlName="scheduledAt" [min]="minDate"></label>
          <label>Duration<select formControlName="durationMinutes"><option [value]="30">30 minutes</option><option [value]="45">45 minutes</option><option [value]="60">1 hour</option><option [value]="90">1 h 30</option></select></label>
        </div>
        <label>Meeting link <span class="input-hint">Optional · must start with https://</span><input type="url" formControlName="externalMeetingUrl" placeholder="https://meet.example.com/…"></label>
        <small class="field-error" *ngIf="form.controls.externalMeetingUrl.invalid && form.controls.externalMeetingUrl.touched">Use a link that starts with https://</small>
        <label>Notes for the candidate <span class="input-hint">Optional</span><textarea formControlName="notes" placeholder="Who will attend, what to prepare…"></textarea></label>
        <button class="primary" type="submit" [disabled]="form.invalid || saving">{{saving ? 'Scheduling…' : 'Schedule interview'}}</button>
      </form>

      <div>
        <div class="tabs" role="tablist" aria-label="Interview filter">
          <button type="button" role="tab" [class.active]="view==='upcoming'" (click)="view='upcoming'">Upcoming <span>{{upcoming.length}}</span></button>
          <button type="button" role="tab" [class.active]="view==='past'" (click)="view='past'">Past & cancelled <span>{{past.length}}</span></button>
        </div>
        <div class="state" *ngIf="loading"><span class="loading-dots" aria-hidden="true"></span>Loading interviews…</div>
        <div class="empty-state" *ngIf="!loading && !visible.length"><div class="empty-illustration" aria-hidden="true">◷</div>
          <h3>{{view==='upcoming' ? 'No upcoming interviews' : 'Nothing here yet'}}</h3>
          <p *ngIf="isRecruiter">Schedule an interview from an application to see it here.</p>
          <p *ngIf="!isRecruiter">When a hiring team invites you, the interview will appear here and in your notifications.</p></div>
        <div class="interview-list" *ngIf="!loading && visible.length">
          <article class="interview-card panel" *ngFor="let x of visible; trackBy: track">
            <div class="interview-date"><strong>{{x.scheduledAt | date:'d'}}</strong><small>{{x.scheduledAt | date:'MMM'}}</small></div>
            <div class="interview-body">
              <div class="application-line-top"><span class="pill" [ngClass]="x.status==='SCHEDULED'?'success':x.status==='CANCELLED'?'danger':'neutral'">{{label(x.status)}}</span><small>{{x.scheduledAt | date:'EEEE, MMM d · HH:mm'}} · {{x.durationMinutes || 45}} min</small></div>
              <h3>{{x.jobTitle || 'Interview'}}</h3>
              <p *ngIf="isRecruiter">with {{x.candidateName || ('candidate ' + x.candidateId.slice(0,8))}}</p>
              <p class="muted" *ngIf="x.notes">{{x.notes}}</p>
              <div class="actions">
                <a class="button primary" *ngIf="x.externalMeetingUrl && x.status==='SCHEDULED'" [href]="x.externalMeetingUrl" target="_blank" rel="noopener noreferrer">Join meeting ↗</a>
                <ng-container *ngIf="isRecruiter && x.status==='SCHEDULED'">
                  <button class="secondary" type="button" (click)="setStatus(x,'COMPLETED')" [disabled]="busyId===x.id">Mark completed</button>
                  <button class="danger" type="button" (click)="setStatus(x,'CANCELLED')" [disabled]="busyId===x.id">Cancel</button>
                </ng-container>
                <button class="link-button" *ngIf="isRecruiter && x.status!=='SCHEDULED'" type="button" (click)="remove(x)" [disabled]="busyId===x.id">Remove</button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  `
})
export class InterviewsComponent implements OnInit {
  items: Interview[] = [];
  applications: Application[] = [];
  view: 'upcoming' | 'past' = 'upcoming';
  loading = true; loadingApplications = true; saving = false; busyId = '';
  message = ''; error = '';
  readonly isRecruiter: boolean;
  readonly minDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  form = this.fb.nonNullable.group({
    applicationId: ['', Validators.required], scheduledAt: ['', Validators.required], durationMinutes: [45],
    externalMeetingUrl: ['', Validators.pattern(/^https:\/\/\S+$/)], notes: ['']
  });

  constructor(private readonly fb: FormBuilder, auth: AuthService, private readonly api: InterviewApiService,
              private readonly recruitment: RecruitmentApiService, private readonly route: ActivatedRoute) {
    this.isRecruiter = auth.hasRole('RECRUITER');
  }

  get schedulable() { return this.applications.filter(a => a.status !== 'REJECTED' && a.status !== 'UNAVAILABLE'); }
  get upcoming() { const now = Date.now(); return this.items.filter(x => x.status === 'SCHEDULED' && new Date(x.scheduledAt).getTime() >= now - 3600000); }
  get past() { return this.items.filter(x => !this.upcoming.includes(x)).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)); }
  get visible() { return this.view === 'upcoming' ? this.upcoming : this.past; }
  label(s: string) { return s.charAt(0) + s.slice(1).toLowerCase(); }
  track(_: number, x: Interview) { return x.id; }

  ngOnInit() {
    this.load();
    if (this.isRecruiter) {
      const preselect = this.route.snapshot.queryParamMap.get('applicationId');
      this.recruitment.recruiterApplications().subscribe({
        next: items => { this.applications = items; this.loadingApplications = false; if (preselect && items.some(a => a.id === preselect)) this.form.controls.applicationId.setValue(preselect); },
        error: () => { this.loadingApplications = false; }
      });
    }
  }

  load() {
    this.loading = true; this.error = '';
    (this.isRecruiter ? this.api.recruiter() : this.api.candidate()).subscribe({
      next: items => { this.items = items; this.loading = false; },
      error: error => { this.error = apiError(error, 'Interviews could not be loaded.'); this.loading = false; }
    });
  }

  create() {
    if (this.form.invalid || this.saving) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const app = this.applications.find(a => a.id === v.applicationId);
    if (!app) return;
    const when = new Date(v.scheduledAt);
    if (when.getTime() <= Date.now()) { this.error = 'Choose a date and time in the future.'; return; }
    this.saving = true; this.error = '';
    this.api.create({
      applicationId: app.id, candidateId: app.candidateId, jobId: app.jobId, jobTitle: app.jobTitle, candidateName: app.candidateName,
      scheduledAt: when.toISOString(), durationMinutes: Number(v.durationMinutes), externalMeetingUrl: v.externalMeetingUrl || '', notes: v.notes || undefined
    }).subscribe({
      next: created => {
        this.items = [...this.items, created].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
        this.saving = false; this.form.reset({applicationId: '', scheduledAt: '', durationMinutes: 45, externalMeetingUrl: '', notes: ''});
        this.flash(`Interview scheduled for ${when.toLocaleString()}.`);
        if (app.status === 'PENDING' || app.status === 'REVIEWING') this.recruitment.updateApplication(app.id, 'INTERVIEW').subscribe({next: u => Object.assign(app, u), error: () => undefined});
      },
      error: error => { this.error = apiError(error, 'The interview could not be scheduled.'); this.saving = false; }
    });
  }

  setStatus(x: Interview, status: string) {
    if (status === 'CANCELLED' && !confirm('Cancel this interview? The candidate will be notified.')) return;
    this.busyId = x.id;
    const call = status === 'CANCELLED'
      ? (this.isRecruiter ? this.api.cancelByRecruiter(x.id) : this.api.cancelByCandidate(x.id))
      : this.api.markDone(x.id);
    call.subscribe({
      next: y => { Object.assign(x, y); this.busyId = ''; this.flash(status === 'CANCELLED' ? 'Interview cancelled.' : 'Interview marked as completed.'); },
      error: error => { this.error = apiError(error, 'The interview could not be updated.'); this.busyId = ''; }
    });
  }

  remove(x: Interview) {
    if (!confirm('Remove this interview from the list?')) return;
    this.busyId = x.id;
    this.api.delete(x.id).subscribe({ next: () => { this.items = this.items.filter(i => i !== x); this.busyId = ''; }, error: error => { this.error = apiError(error, 'The interview could not be removed.'); this.busyId = ''; } });
  }

  private flash(message: string) { this.message = message; window.setTimeout(() => { if (this.message === message) this.message = ''; }, 5000); }
}
