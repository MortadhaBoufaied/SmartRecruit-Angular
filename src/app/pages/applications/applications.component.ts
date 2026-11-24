import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {catchError, forkJoin, of} from 'rxjs';
import {apiError} from '../../core/api-error';
import {Application, Interview} from '../../models/api.models';
import {InterviewApiService} from '../../services/interview-api.service';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {IconComponent} from '../../shared/icon.component';
import {ago, dateOnly, dateTime, hue, initials, statusLabel} from '../../shared/labels';
import {StageTrackComponent} from '../../shared/stage-track.component';
import {StatusComponent} from '../../shared/status.component';

type Filter = 'ACTIVE' | 'CLOSED' | 'ALL';
const ACTIVE = ['PENDING', 'REVIEWING', 'INTERVIEW'];

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, StatusComponent, StageTrackComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>My applications</h1><p>Where each application stands, and what happens next.</p></div>
        <a class="btn" routerLink="/jobs"><sr-icon name="search" />Find more jobs</a>
      </div>

      <details class="explain">
        <summary><sr-icon name="help" />What do the stages mean?</summary>
        <dl>
          <div><dt><span class="status wait">Applied</span></dt><dd>The recruiter has your application but hasn't opened it yet.</dd></div>
          <div><dt><span class="status info">In review</span></dt><dd>The recruiter is reading your CV and message.</dd></div>
          <div><dt><span class="status plum">Interview stage</span></dt><dd>You're invited to an interview. You'll meet in SmartRecruit's video room; the time is in Interviews.</dd></div>
          <div><dt><span class="status ok">Hired</span></dt><dd>The company chose you. Congratulations! They'll contact you about next steps.</dd></div>
          <div><dt><span class="status bad">Not selected</span></dt><dd>The company moved on with other candidates. It's worth applying to similar roles.</dd></div>
          <div><dt><span class="status">Role removed</span></dt><dd>The company deleted the job post, so it can't move forward.</dd></div>
        </dl>
      </details>

      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" (click)="load()">Try again</button></div>

      <div class="tabs" role="tablist" aria-label="Filter applications">
        <button role="tab" *ngFor="let f of filters" [attr.aria-selected]="filter === f.value" (click)="filter = f.value">
          {{ f.label }}<span class="count">{{ count(f.value) }}</span></button>
      </div>

      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack"><div class="skeleton block" *ngFor="let s of [1,2,3]"></div></div></div>

      <div class="grid aside" *ngIf="!loading && items.length">
        <section class="sheet" aria-label="Applications">
          <div class="list" *ngIf="visible.length; else noneHere">
            <button type="button" class="item" *ngFor="let app of visible; trackBy: track" [class.selected]="app.id === selected?.id"
                    (click)="select(app)" [attr.aria-pressed]="app.id === selected?.id">
              <span class="logo md" aria-hidden="true" [attr.data-tone]="hue(app.businessName || app.jobTitle)">{{ initials(app.businessName || app.jobTitle) }}</span>
              <div class="item-main"><h3>{{ app.jobTitle || 'Role' }}</h3><small>{{ app.businessName }}{{ app.businessName ? ' · ' : '' }}{{ ago(app.updatedAt || app.createdAt) }}</small></div>
              <sr-status [value]="app.status" />
            </button>
          </div>
          <ng-template #noneHere><div class="empty"><p>{{ filter === 'ACTIVE' ? 'Nothing in progress right now.' : 'No closed applications.' }}</p></div></ng-template>
        </section>

        <section class="sheet" *ngIf="selected as app" aria-live="polite" style="position:sticky;top:76px">
          <div class="sheet-pad stack" style="gap:16px">
            <div class="stack tight">
              <h2>{{ app.jobTitle || 'Role' }}</h2>
              <p class="muted">{{ app.businessName }}</p>
            </div>
            <sr-stage-track [status]="app.status" />
            <p>{{ explain(app) }}</p>

            <div class="well stack tight" *ngIf="interviewFor(app) as i">
              <strong>{{ i.status === 'SCHEDULED' ? 'Interview booked' : 'Interview ' + statusLabel(i.status).toLowerCase() }}</strong>
              <span class="small"><sr-icon name="calendar" /> {{ dateTime(i.scheduledAt) }} · {{ i.durationMinutes }} min</span>
              <div class="row" style="margin-top:6px" *ngIf="i.status === 'SCHEDULED'">
                <a class="btn btn-primary btn-sm" [routerLink]="['/interviews', i.id, 'room']"><sr-icon name="video" />Go to the interview room</a>
                <a class="btn btn-sm" routerLink="/interviews">Manage</a>
              </div>
            </div>

            <div class="stack tight" *ngIf="app.message">
              <span class="label">Your message</span>
              <blockquote class="quote">{{ app.message }}</blockquote>
            </div>

            <div class="meta" style="display:grid;gap:4px">
              <span>Applied on {{ dateOnly(app.createdAt) }}</span>
              <span *ngIf="app.updatedAt && app.updatedAt !== app.createdAt">Last update {{ ago(app.updatedAt) }}</span>
            </div>
            <a class="btn" *ngIf="app.status !== 'UNAVAILABLE'" [routerLink]="['/jobs', app.jobId]">View the job post</a>
          </div>
        </section>
      </div>

      <div class="sheet empty" *ngIf="!loading && !error && !items.length">
        <span class="empty-mark"><sr-icon name="inbox" /></span>
        <h3>You haven't applied yet</h3>
        <p>Find a role you like and apply with your CV. Every step will show up here.</p>
        <a class="btn btn-primary" routerLink="/jobs">Browse open roles</a>
      </div>
    </div>
  `
})
export class ApplicationsComponent implements OnInit {
  readonly ago = ago; readonly dateTime = dateTime; readonly dateOnly = dateOnly; readonly initials = initials;
  readonly hue = hue; readonly statusLabel = statusLabel;
  readonly filters: {value: Filter; label: string}[] = [{value: 'ACTIVE', label: 'In progress'}, {value: 'CLOSED', label: 'Closed'}, {value: 'ALL', label: 'All'}];
  items: Application[] = [];
  interviews: Interview[] = [];
  selected: Application | null = null;
  filter: Filter = 'ACTIVE';
  loading = true;
  error = '';

  constructor(private readonly api: RecruitmentApiService, private readonly interviewApi: InterviewApiService,
              private readonly route: ActivatedRoute, private readonly router: Router) {}

  ngOnInit() { this.load(); }

  get visible() {
    return this.items.filter(a => this.filter === 'ALL' || (this.filter === 'ACTIVE') === ACTIVE.includes(a.status));
  }
  count(filter: Filter) {
    return filter === 'ALL' ? this.items.length : this.items.filter(a => (filter === 'ACTIVE') === ACTIVE.includes(a.status)).length;
  }
  track(_: number, a: Application) { return a.id; }
  interviewFor(app: Application) {
    return this.interviews.filter(i => i.applicationId === app.id).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
  }

  explain(app: Application) {
    switch (app.status) {
      case 'PENDING': return 'Your application was received. The recruiter has not opened it yet.';
      case 'REVIEWING': return 'The recruiter is reviewing your CV and message.';
      case 'INTERVIEW': return 'You are at the interview stage. Interview details appear below once booked.';
      case 'HIRED': return 'Congratulations, you got the job. The company will contact you about next steps.';
      case 'REJECTED': return 'The company decided not to move forward this time. Other roles may suit you better.';
      default: return 'The company removed this role. Your application history is kept.';
    }
  }

  select(app: Application) {
    this.selected = app;
    void this.router.navigate([], {relativeTo: this.route, queryParams: {id: app.id}, replaceUrl: true});
  }

  load() {
    this.loading = true; this.error = '';
    forkJoin({
      apps: this.api.candidateApplications(),
      interviews: this.interviewApi.candidate().pipe(catchError(() => of([] as Interview[])))
    }).subscribe({
      next: ({apps, interviews}) => {
        this.items = [...apps].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
        this.interviews = interviews;
        const wanted = this.route.snapshot.queryParamMap.get('id');
        this.selected = this.items.find(a => a.id === wanted) ?? this.items.find(a => ACTIVE.includes(a.status)) ?? this.items[0] ?? null;
        if (this.selected && !ACTIVE.includes(this.selected.status)) this.filter = 'ALL';
        if (!this.items.some(a => ACTIVE.includes(a.status))) this.filter = 'ALL';
        this.loading = false;
      },
      error: error => { this.error = apiError(error, 'Your applications could not be loaded.'); this.loading = false; }
    });
  }
}
