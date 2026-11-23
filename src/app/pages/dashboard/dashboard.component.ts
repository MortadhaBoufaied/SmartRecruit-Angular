import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {catchError, forkJoin, Observable, of} from 'rxjs';
import {AuthService} from '../../core/auth.service';
import {Application, CandidateCv, Interview, Job, JobRecommendation} from '../../models/api.models';
import {CvApiService} from '../../services/cv-api.service';
import {InterviewApiService} from '../../services/interview-api.service';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {IconComponent} from '../../shared/icon.component';
import {ago, dateTime, initials} from '../../shared/labels';
import {StageTrackComponent} from '../../shared/stage-track.component';
import {StatusComponent} from '../../shared/status.component';

/** A failing service shows an empty section instead of breaking the whole overview. */
function soft<T>(source: Observable<T>, fallback: T): Observable<T> { return source.pipe(catchError(() => of(fallback))); }

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, StatusComponent, StageTrackComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ greeting }}, {{ firstName }}</h1>
          <p *ngIf="isCandidate">{{ candidateSummary }}</p>
          <p *ngIf="isRecruiter">{{ recruiterSummary }}</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-primary" *ngIf="isCandidate" routerLink="/jobs"><sr-icon name="search" />Find jobs</a>
          <a class="btn btn-primary" *ngIf="isRecruiter" routerLink="/recruiter" [queryParams]="{new: 1}"><sr-icon name="plus" />Post a job</a>
        </div>
      </div>

      <div class="figures" *ngIf="loading"><div class="figure" *ngFor="let s of [1,2,3,4]"><div class="skeleton line" style="width:40%;height:26px"></div><div class="skeleton line" style="width:70%"></div></div></div>

      <!-- ============================== candidate -->
      <ng-container *ngIf="!loading && isCandidate">
        <div class="alert notice" *ngIf="!cvs.length">
          <p><strong>Upload your CV to start applying.</strong> It also unlocks job matches based on your skills.</p>
          <a class="btn btn-sm btn-primary" routerLink="/cvs">Upload a CV</a>
        </div>

        <div class="figures">
          <a class="figure" routerLink="/applications"><b>{{ active }}</b><span>Applications in progress</span></a>
          <a class="figure accent" routerLink="/interviews"><b>{{ upcoming.length }}</b><span>Upcoming interviews</span></a>
          <a class="figure" routerLink="/applications"><b>{{ count('HIRED') }}</b><span>Offers</span></a>
          <a class="figure" routerLink="/cvs"><b>{{ cvs.length }}</b><span>{{ cvs.length === 1 ? 'CV on file' : 'CVs on file' }}</span></a>
        </div>

        <div class="grid aside">
          <section class="sheet" aria-labelledby="recent-title">
            <div class="sheet-head"><h2 id="recent-title">Your applications</h2><a class="btn btn-quiet btn-sm" routerLink="/applications">See all</a></div>
            <div class="list" *ngIf="recent.length; else noApps">
              <a class="item" *ngFor="let app of recent" [routerLink]="['/applications']" [queryParams]="{id: app.id}" style="display:grid;gap:10px">
                <div class="row between">
                  <div class="stack tight"><h3>{{ app.jobTitle || 'Role' }}</h3><small>{{ app.businessName }}{{ app.businessName ? ' · ' : '' }}applied {{ ago(app.createdAt) }}</small></div>
                  <sr-status [value]="app.status" />
                </div>
                <sr-stage-track [status]="app.status" />
              </a>
            </div>
            <ng-template #noApps>
              <div class="empty"><span class="empty-mark"><sr-icon name="inbox" /></span><h3>No applications yet</h3>
                <p>When you apply, you can follow each step here, from review to interview to offer.</p>
                <a class="btn btn-primary" routerLink="/jobs">Browse open roles</a></div>
            </ng-template>
          </section>

          <div class="stack">
            <section class="sheet" aria-labelledby="next-title">
              <div class="sheet-head"><h2 id="next-title">Next interview</h2></div>
              <div class="sheet-body stack" *ngIf="upcoming[0] as next; else noInterview">
                <h3>{{ next.jobTitle || 'Interview' }}</h3>
                <div class="meta" style="display:grid;gap:6px">
                  <span><sr-icon name="calendar" />{{ dateTime(next.scheduledAt) }}</span>
                  <span><sr-icon name="clock" />{{ next.durationMinutes }} minutes</span>
                </div>
                <a class="btn btn-primary" [href]="next.externalMeetingUrl" target="_blank" rel="noopener"><sr-icon name="video" />Open meeting link</a>
              </div>
              <ng-template #noInterview><div class="sheet-body"><p class="muted">No interview scheduled. Recruiters book them from your application.</p></div></ng-template>
            </section>

            <section class="sheet" aria-labelledby="match-title">
              <div class="sheet-head"><h2 id="match-title">Matches for your CV</h2></div>
              <div class="list" *ngIf="recommendations.length; else noMatch">
                <a class="item" *ngFor="let rec of recommendations.slice(0, 4)" [routerLink]="['/jobs', rec.jobId]">
                  <div class="item-main"><h3>{{ rec.title }}</h3><small>{{ rec.location || 'Location not set' }}</small>
                    <div class="fit-bar" style="margin-top:6px"><b [style.width.%]="rec.score"></b></div></div>
                  <strong style="color:var(--saffron-ink)">{{ rec.score | number:'1.0-0' }}%</strong>
                </a>
              </div>
              <ng-template #noMatch><div class="sheet-body"><p class="muted">{{ cvs.length ? 'Run a CV check to get matches based on your skills.' : 'Matches appear once you upload a CV and run a CV check.' }}</p>
                <a class="btn btn-sm" style="margin-top:10px" routerLink="/cvs">{{ cvs.length ? 'Check my CV' : 'Upload a CV' }}</a></div></ng-template>
            </section>
          </div>
        </div>
      </ng-container>

      <!-- ============================== recruiter -->
      <ng-container *ngIf="!loading && isRecruiter">
        <div class="figures">
          <a class="figure" routerLink="/recruiter"><b>{{ openJobs }}</b><span>Open roles</span></a>
          <a class="figure accent" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}"><b>{{ count('PENDING') }}</b><span>New applications to review</span></a>
          <a class="figure" routerLink="/interviews"><b>{{ upcoming.length }}</b><span>Upcoming interviews</span></a>
          <a class="figure" routerLink="/analytics"><b>{{ count('HIRED') }}</b><span>Hires</span></a>
        </div>

        <div class="grid aside">
          <section class="sheet" aria-labelledby="review-title">
            <div class="sheet-head"><h2 id="review-title">Waiting for your review</h2><a class="btn btn-quiet btn-sm" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}">Open pipeline</a></div>
            <div class="list" *ngIf="toReview.length; else allReviewed">
              <a class="item" *ngFor="let app of toReview" routerLink="/recruiter" [queryParams]="{view: 'pipeline', app: app.id}">
                <span class="avatar" aria-hidden="true">{{ initials(app.candidateName) }}</span>
                <div class="item-main"><h3>{{ app.candidateName || 'Candidate' }}</h3><small>{{ app.jobTitle }} · applied {{ ago(app.createdAt) }}</small></div>
                <sr-status [value]="app.status" />
              </a>
            </div>
            <ng-template #allReviewed>
              <div class="empty"><span class="empty-mark"><sr-icon name="check" /></span>
                <h3>{{ applications.length ? 'You are up to date' : 'No applications yet' }}</h3>
                <p>{{ applications.length ? 'Every application has been reviewed.' : (jobs.length ? 'Applications show up here as candidates apply.' : 'Post your first role to start receiving applications.') }}</p>
                <a class="btn btn-primary" *ngIf="!jobs.length" routerLink="/recruiter" [queryParams]="{new: 1}">Post a job</a></div>
            </ng-template>
          </section>

          <div class="stack">
            <section class="sheet" aria-labelledby="soon-title">
              <div class="sheet-head"><h2 id="soon-title">Coming up</h2><a class="btn btn-quiet btn-sm" routerLink="/interviews">Calendar</a></div>
              <div class="list" *ngIf="upcoming.length; else nothingSoon">
                <div class="item" *ngFor="let i of upcoming.slice(0, 4)">
                  <div class="item-main"><h3>{{ i.candidateName || 'Candidate' }}</h3><small>{{ i.jobTitle }} · {{ dateTime(i.scheduledAt) }}</small></div>
                  <span class="status wait" *ngIf="i.pendingDelayRequest">New time asked</span>
                </div>
              </div>
              <ng-template #nothingSoon><div class="sheet-body"><p class="muted">No interviews scheduled.</p></div></ng-template>
            </section>
            <section class="sheet" aria-labelledby="roles-title">
              <div class="sheet-head"><h2 id="roles-title">Your open roles</h2></div>
              <div class="list" *ngIf="openRoles.length; else noRoles">
                <a class="item" *ngFor="let job of openRoles.slice(0, 5)" routerLink="/recruiter" [queryParams]="{job: job.id}">
                  <div class="item-main"><h3>{{ job.title }}</h3><small>{{ job.location }}</small></div>
                  <small><strong>{{ job.applicationCount ?? 0 }}</strong> applied</small>
                </a>
              </div>
              <ng-template #noRoles><div class="sheet-body"><p class="muted">No open roles.</p></div></ng-template>
            </section>
          </div>
        </div>
      </ng-container>
    </div>
  `
})
export class DashboardComponent implements OnInit {
  readonly ago = ago;
  readonly dateTime = dateTime;
  readonly initials = initials;
  loading = true;
  applications: Application[] = [];
  interviews: Interview[] = [];
  cvs: CandidateCv[] = [];
  recommendations: JobRecommendation[] = [];
  jobs: Job[] = [];

  constructor(public readonly auth: AuthService, private readonly router: Router, private readonly recruitment: RecruitmentApiService,
              private readonly cvApi: CvApiService, private readonly interviewsApi: InterviewApiService) {}

  get isCandidate() { return this.auth.hasRole('CANDIDATE'); }
  get isRecruiter() { return this.auth.hasRole('RECRUITER'); }
  get firstName() { return this.auth.user()?.fullName?.trim().split(/\s+/)[0] || 'there'; }
  get greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  get upcoming() {
    const now = Date.now();
    return this.interviews.filter(i => i.status === 'SCHEDULED' && new Date(i.scheduledAt).getTime() >= now)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }
  get active() { return this.applications.filter(a => ['PENDING', 'REVIEWING', 'INTERVIEW'].includes(a.status)).length; }
  get recent() { return this.applications.slice(0, 4); }
  get toReview() { return this.applications.filter(a => a.status === 'PENDING').slice(0, 6); }
  get openRoles() { return this.jobs.filter(j => j.status === 'OPEN'); }
  get openJobs() { return this.openRoles.length; }
  count(status: string) { return this.applications.filter(a => a.status === status).length; }

  get candidateSummary() {
    if (!this.applications.length) return 'Start by uploading your CV, then apply to roles that fit.';
    const next = this.upcoming[0];
    if (next) return `You have an interview for ${next.jobTitle || 'a role'} on ${dateTime(next.scheduledAt)}.`;
    return `${this.active} of your applications ${this.active === 1 ? 'is' : 'are'} moving through hiring.`;
  }
  get recruiterSummary() {
    const pending = this.count('PENDING');
    if (!this.jobs.length) return 'Post a role to start receiving applications.';
    return pending ? `${pending} new ${pending === 1 ? 'application is' : 'applications are'} waiting for your review.` : 'You have reviewed every new application.';
  }

  ngOnInit() {
    if (this.auth.hasRole('PLATFORM_ADMINISTRATOR')) { void this.router.navigateByUrl('/admin'); return; }
    const byNewest = (a: Application, b: Application) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    if (this.isRecruiter) {
      forkJoin({
        jobs: soft(this.recruitment.recruiterJobs(), [] as Job[]),
        applications: soft(this.recruitment.recruiterApplications(), [] as Application[]),
        interviews: soft(this.interviewsApi.recruiter(), [] as Interview[])
      }).subscribe(r => { this.jobs = r.jobs; this.applications = [...r.applications].sort(byNewest); this.interviews = r.interviews; this.loading = false; });
    } else {
      forkJoin({
        applications: soft(this.recruitment.candidateApplications(), [] as Application[]),
        cvs: soft(this.cvApi.list(), [] as CandidateCv[]),
        recommendations: soft(this.cvApi.recommendations(), [] as JobRecommendation[]),
        interviews: soft(this.interviewsApi.candidate(), [] as Interview[])
      }).subscribe(r => {
        this.applications = [...r.applications].sort(byNewest);
        this.cvs = r.cvs.filter(c => c.status === 'ACTIVE');
        this.recommendations = r.recommendations;
        this.interviews = r.interviews;
        this.loading = false;
      });
    }
  }
}
