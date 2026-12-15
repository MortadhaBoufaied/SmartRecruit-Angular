import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {catchError, forkJoin, Observable, of} from 'rxjs';
import {AuthService} from '../../core/auth.service';
import {Application, Business, CandidateCv, Interview, Job, JobRecommendation} from '../../models/api.models';
import {CvApiService} from '../../services/cv-api.service';
import {InterviewApiService} from '../../services/interview-api.service';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {IconComponent} from '../../shared/icon.component';
import {DoorComponent} from '../../shared/door.component';
import {ago, dateTime, dayLabel, hue, initials} from '../../shared/labels';
import {StageTrackComponent} from '../../shared/stage-track.component';
import {StatusComponent} from '../../shared/status.component';

interface Step { title: string; hint: string; done: boolean; action?: string; link?: string; params?: Record<string, string | number>; }

/** A failing service shows an empty section instead of breaking the whole overview. */
function soft<T>(source: Observable<T>, fallback: T): Observable<T> { return source.pipe(catchError(() => of(fallback))); }

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, StatusComponent, StageTrackComponent, DoorComponent],
  template: `
    <div class="page">
      <section class="welcome" aria-labelledby="welcome-title">
        <div class="welcome-copy">
          <h1 id="welcome-title">{{ greeting }}, {{ firstName }}</h1>
          <p *ngIf="isCandidate">{{ loading ? 'Gathering your applications and interviews…' : candidateSummary }}</p>
          <p *ngIf="isRecruiter">{{ loading ? 'Gathering your roles and applicants…' : recruiterSummary }}</p>
          <div class="page-actions">
            <ng-container *ngIf="isCandidate">
              <a class="btn btn-sun" routerLink="/jobs"><sr-icon name="search" />Find jobs</a>
              <a class="btn btn-on-dark" routerLink="/applications">My applications</a>
            </ng-container>
            <ng-container *ngIf="isRecruiter">
              <a class="btn btn-sun" routerLink="/recruiter" [queryParams]="{new: 1}"><sr-icon name="plus" />Post a job</a>
              <a class="btn btn-on-dark" routerLink="/recruiter" [queryParams]="{view: 'pipeline'}">Open pipeline</a>
            </ng-container>
          </div>
        </div>
        <sr-door />
      </section>

      <div class="figures" *ngIf="loading"><div class="figure" *ngFor="let s of [1,2,3,4]"><div class="skeleton line" style="width:40%;height:26px"></div><div class="skeleton line" style="width:70%"></div></div></div>

      <!-- ============================== candidate -->
      <ng-container *ngIf="!loading && isCandidate">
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
            <ng-container *ngTemplateOutlet="checklist; context: {$implicit: candidateSteps}" />
            <section class="sheet" aria-labelledby="next-title">
              <div class="sheet-head"><h2 id="next-title">Next interview</h2></div>
              <div class="sheet-body stack" *ngIf="upcoming[0] as next; else noInterview">
                <div class="row"><h3 class="grow">{{ next.jobTitle || 'Interview' }}</h3><span class="badge-new" *ngIf="isSoon(next.scheduledAt)">{{ dayLabel(next.scheduledAt) }}</span></div>
                <div class="meta" style="display:grid;gap:6px">
                  <span><sr-icon name="calendar" />{{ dateTime(next.scheduledAt) }}</span>
                  <span><sr-icon name="clock" />{{ next.durationMinutes }} minutes</span>
                </div>
                <a class="btn btn-primary" [routerLink]="['/interviews', next.id, 'room']"><sr-icon name="video" />{{ roomOpen(next) ? 'Join the interview' : 'Test camera & mic' }}</a>
                <small>It takes place in SmartRecruit's video room. The room opens an hour before.</small>
              </div>
              <ng-template #noInterview><div class="sheet-body"><p class="muted">No interview scheduled. Recruiters book them from your application.</p></div></ng-template>
            </section>

            <section class="sheet" aria-labelledby="match-title">
              <div class="sheet-head"><h2 id="match-title">Matches for your CV</h2></div>
              <div class="list" *ngIf="recommendations.length; else noMatch">
                <a class="item" *ngFor="let rec of recommendations.slice(0, 4)" [routerLink]="['/jobs', rec.jobId]">
                  <div class="item-main"><h3>{{ rec.title }}</h3><small>{{ rec.location || 'Location not set' }}</small>
                    <div class="fit-bar" style="margin-top:6px"><b [style.width.%]="rec.score"></b></div></div>
                  <span class="score-pill" [class.high]="rec.score >= 70" title="Advisory CV/job text-match indicator; not a hiring probability">{{ rec.score | number:'1.0-0' }}/100</span>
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
                <span class="avatar" aria-hidden="true" [attr.data-tone]="hue(app.candidateName)">{{ initials(app.candidateName) }}</span>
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
            <ng-container *ngTemplateOutlet="checklist; context: {$implicit: recruiterSteps}" />
            <section class="sheet" aria-labelledby="soon-title">
              <div class="sheet-head"><h2 id="soon-title">Coming up</h2><a class="btn btn-quiet btn-sm" routerLink="/interviews">Calendar</a></div>
              <div class="list" *ngIf="upcoming.length; else nothingSoon">
                <div class="item" *ngFor="let i of upcoming.slice(0, 4)">
                  <div class="date-chip" [class.soon]="isSoon(i.scheduledAt)" style="width:48px;flex:none;padding:5px 0" aria-hidden="true"><b style="font-size:1.1rem">{{ i.scheduledAt | date:'d' }}</b><span>{{ i.scheduledAt | date:'MMM' }}</span></div>
                  <div class="item-main"><h3>{{ i.candidateName || 'Candidate' }}</h3><small>{{ i.jobTitle }} · {{ i.scheduledAt | date:'HH:mm' }}</small>
                    <span class="status wait" *ngIf="i.pendingDelayRequest" style="justify-self:start;margin-top:4px">Asked for another time</span></div>
                  <a class="btn btn-sun btn-sm" *ngIf="roomOpen(i)" [routerLink]="['/interviews', i.id, 'room']">Join</a>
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

      <ng-template #checklist let-steps>
        <section class="sheet" *ngIf="!loading && doneCount(steps) < steps.length" aria-labelledby="steps-title">
          <div class="sheet-head" style="display:grid;gap:10px">
            <div class="row between"><h2 id="steps-title">Get set up</h2><small><strong style="color:var(--sea-deep)">{{ doneCount(steps) }} of {{ steps.length }}</strong> done</small></div>
            <div class="steps-meter" [style.--n]="steps.length" aria-hidden="true"><i *ngFor="let st of steps" [class.on]="st.done"></i></div>
          </div>
          <div class="list">
            <div class="step" *ngFor="let st of steps; let i = index" [class.done]="st.done" [class.next]="i === firstOpen(steps)">
              <span class="step-mark" aria-hidden="true"><sr-icon name="check" /></span>
              <div class="item-main"><h3>{{ st.title }}</h3><small *ngIf="!st.done">{{ st.hint }}</small></div>
              <a class="btn btn-sm" *ngIf="!st.done && st.link" [class.btn-primary]="i === firstOpen(steps)" [routerLink]="st.link" [queryParams]="st.params || null">{{ st.action }}</a>
              <span class="sr-only">{{ st.done ? 'Done' : 'To do' }}</span>
            </div>
          </div>
        </section>
      </ng-template>
    </div>
  `
})
export class DashboardComponent implements OnInit {
  readonly ago = ago;
  readonly dateTime = dateTime;
  readonly initials = initials;
  readonly hue = hue;
  readonly dayLabel = dayLabel;
  loading = true;
  businesses: Business[] = [];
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
  /** The interview room is open: from an hour before the start to two hours after the planned end. */
  roomOpen(i: Interview) {
    const start = new Date(i.scheduledAt).getTime(), now = Date.now();
    return now >= start - 3600000 && now <= start + (i.durationMinutes + 120) * 60000;
  }

  /** Within the next 24 hours. */
  isSoon(iso: string) { const t = new Date(iso).getTime() - Date.now(); return t >= 0 && t < 86400000; }
  doneCount(steps: Step[]) { return steps.filter(s => s.done).length; }
  firstOpen(steps: Step[]) { return steps.findIndex(s => !s.done); }

  get candidateSteps(): Step[] {
    return [
      {title: 'Upload your CV', hint: 'PDF or Word, up to 10 MB.', done: this.cvs.length > 0, action: 'Upload', link: '/cvs'},
      {title: 'Check your CV', hint: 'Get a score and job matches based on your skills.', done: this.recommendations.length > 0, action: 'Check', link: '/cvs'},
      {title: 'Apply to a role', hint: 'Send your CV with a short message.', done: this.applications.length > 0, action: 'Find jobs', link: '/jobs'},
      {title: 'Get an interview', hint: 'Recruiters book interviews from your application.', done: this.interviews.length > 0}
    ];
  }
  get recruiterSteps(): Step[] {
    return [
      {title: 'Describe your company', hint: 'Candidates see it next to every role.', done: this.businesses.length > 0, action: 'Add company', link: '/recruiter', params: {view: 'company'}},
      {title: 'Post your first role', hint: 'It goes live on the public job board.', done: this.jobs.length > 0, action: 'Post a job', link: '/recruiter', params: {new: 1}},
      {title: 'Review an application', hint: 'Move a candidate to review, interview or hire.', done: this.applications.some(a => a.status !== 'PENDING'), action: 'Open pipeline', link: '/recruiter', params: {view: 'pipeline'}},
      {title: 'Book an interview', hint: 'Add a Zoom, Meet or Teams link for the candidate.', done: this.interviews.length > 0, action: 'Book', link: '/recruiter', params: {view: 'pipeline'}}
    ];
  }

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
        businesses: soft(this.recruitment.recruiterBusinesses(), [] as Business[]),
        applications: soft(this.recruitment.recruiterApplications(), [] as Application[]),
        interviews: soft(this.interviewsApi.recruiter(), [] as Interview[])
      }).subscribe(r => { this.jobs = r.jobs; this.businesses = r.businesses; this.applications = [...r.applications].sort(byNewest); this.interviews = r.interviews; this.loading = false; });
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
