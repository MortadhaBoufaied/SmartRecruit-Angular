import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, Observable, of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Application, CandidateCv, Interview, Job, JobRecommendation } from '../../models/api.models';
import { CvApiService } from '../../services/cv-api.service';
import { InterviewApiService } from '../../services/interview-api.service';
import { NotificationApiService } from '../../services/notification-api.service';
import { RecruitmentApiService } from '../../services/recruitment-api.service';

/** A section that could not be loaded is shown as "unavailable" instead of breaking the whole page. */
const soft = <T>(source: Observable<T>, fallback: T) => source.pipe(catchError(() => of(fallback)));

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-intro">
      <span class="page-kicker">{{isRecruiter ? 'RECRUITER OVERVIEW' : 'YOUR SMARTRECRUIT HOME'}}</span>
      <h1>{{greeting}}, {{firstName}}.</h1>
      <p>{{isRecruiter ? 'Here is what needs your attention across your roles today.' : 'Here is where your job search stands today.'}}</p>
    </div>

    <div class="state" *ngIf="loading"><span class="loading-dots" aria-hidden="true"></span>Preparing your overview…</div>

    <!-- ================= CANDIDATE ================= -->
    <ng-container *ngIf="!loading && isCandidate">
      <section class="dashboard-hero" *ngIf="!cvs.length" aria-label="Get started">
        <div><span class="hero-eyebrow">First step</span><h2>Upload your CV to start applying.</h2><p>Get an ATS review, personalised role recommendations and one-click applications.</p><a class="button mint-button" routerLink="/cvs">Upload my CV <span aria-hidden="true">→</span></a></div>
        <div class="dashboard-hero-art" aria-hidden="true"><span>CV</span><i></i><b></b></div>
      </section>

      <div class="stat-row">
        <a class="stat-tile" routerLink="/applications"><small>Applications</small><strong>{{applications.length}}</strong><span>{{activeApplications}} in progress</span></a>
        <a class="stat-tile" routerLink="/interviews" [class.highlight]="upcoming.length"><small>Upcoming interviews</small><strong>{{upcoming.length}}</strong><span>{{upcoming[0] ? (upcoming[0].scheduledAt | date:'EEE d MMM, HH:mm') : 'None scheduled'}}</span></a>
        <a class="stat-tile" routerLink="/cvs"><small>CVs</small><strong>{{cvs.length}}</strong><span>{{cvs.length ? 'Ready to apply' : 'Upload one to apply'}}</span></a>
        <a class="stat-tile" routerLink="/notifications" [class.highlight]="unread"><small>Unread updates</small><strong>{{unread}}</strong><span>{{unread ? 'Open your inbox' : 'All caught up'}}</span></a>
      </div>

      <div class="split dashboard-split">
        <section class="panel">
          <div class="section-heading"><div><h2>Recent applications</h2><p>Latest status for each role.</p></div><a class="link-button" routerLink="/applications">All →</a></div>
          <div class="empty-state compact-empty" *ngIf="!applications.length"><h3>No applications yet</h3><p>Find a role and apply with your CV.</p><a class="button primary" routerLink="/jobs">Explore roles</a></div>
          <ul class="dash-list" *ngIf="applications.length">
            <li *ngFor="let a of applications.slice(0,5)"><div><strong>{{a.jobTitle || 'Role'}}</strong><small>Updated {{(a.updatedAt || a.createdAt) | date:'mediumDate'}}</small></div><span class="pill" [ngClass]="statusClass(a.status)">{{label(a.status)}}</span></li>
          </ul>
        </section>
        <section class="panel">
          <div class="section-heading"><div><h2>Recommended for you</h2><p>Based on your latest CV.</p></div><a class="link-button" routerLink="/jobs">Browse →</a></div>
          <div class="empty-state compact-empty" *ngIf="!recommendations.length"><h3>No recommendations yet</h3><p>{{cvs.length ? 'New matches appear as recruiters publish roles.' : 'Upload a CV to get personalised matches.'}}</p></div>
          <ul class="dash-list" *ngIf="recommendations.length">
            <li *ngFor="let r of recommendations.slice(0,5)"><div><a [routerLink]="['/jobs', r.jobId]"><strong>{{r.title}}</strong></a><small>{{r.location || 'Location not specified'}} · {{r.reason}}</small></div><span class="match-score">{{r.score | number:'1.0-0'}}%</span></li>
          </ul>
        </section>
      </div>

      <section class="panel" *ngIf="upcoming.length">
        <div class="section-heading"><div><h2>Next interviews</h2></div><a class="link-button" routerLink="/interviews">All →</a></div>
        <ul class="dash-list"><li *ngFor="let i of upcoming.slice(0,3)"><div><strong>{{i.jobTitle || 'Interview'}}</strong><small>{{i.scheduledAt | date:'EEEE d MMMM, HH:mm'}} · {{i.durationMinutes || 45}} min</small></div><a class="button primary small" *ngIf="i.externalMeetingUrl" [href]="i.externalMeetingUrl" target="_blank" rel="noopener noreferrer">Join</a></li></ul>
      </section>
    </ng-container>

    <!-- ================= RECRUITER ================= -->
    <ng-container *ngIf="!loading && isRecruiter">
      <section class="dashboard-hero" *ngIf="!jobs.length" aria-label="Get started">
        <div><span class="hero-eyebrow">First step</span><h2>Publish your first role.</h2><p>Add your business, draft a role and publish it to start receiving applications.</p><a class="button mint-button" routerLink="/recruiter">Open recruiter workspace <span aria-hidden="true">→</span></a></div>
        <div class="dashboard-hero-art" aria-hidden="true"><span>SR</span><i></i><b></b></div>
      </section>

      <div class="stat-row">
        <a class="stat-tile" routerLink="/recruiter"><small>Published roles</small><strong>{{count(jobs,'PUBLISHED')}}</strong><span>{{count(jobs,'DRAFT')}} drafts</span></a>
        <a class="stat-tile" routerLink="/recruiter" [class.highlight]="newApplications"><small>New applications</small><strong>{{newApplications}}</strong><span>{{applications.length}} in total</span></a>
        <a class="stat-tile" routerLink="/interviews"><small>Upcoming interviews</small><strong>{{upcoming.length}}</strong><span>{{upcoming[0] ? (upcoming[0].scheduledAt | date:'EEE d MMM, HH:mm') : 'None scheduled'}}</span></a>
        <a class="stat-tile" routerLink="/recruiter"><small>Hired</small><strong>{{count(applications,'HIRED')}}</strong><span>{{count(applications,'INTERVIEW')}} at interview stage</span></a>
      </div>

      <div class="split dashboard-split">
        <section class="panel">
          <div class="section-heading"><div><h2>Applications to review</h2><p>Newest first.</p></div><a class="link-button" routerLink="/recruiter">Review →</a></div>
          <div class="empty-state compact-empty" *ngIf="!applications.length"><h3>No applications yet</h3><p>They appear here as soon as candidates apply.</p></div>
          <ul class="dash-list" *ngIf="applications.length">
            <li *ngFor="let a of recentApplications"><div><strong>{{a.candidateName || 'Candidate'}}</strong><small>{{a.jobTitle || 'Role'}} · {{a.createdAt | date:'mediumDate'}}</small></div><span class="pill" [ngClass]="statusClass(a.status)">{{label(a.status)}}</span></li>
          </ul>
        </section>
        <section class="panel">
          <div class="section-heading"><div><h2>Your roles</h2><p>Applications per role.</p></div><a class="link-button" routerLink="/recruiter">Manage →</a></div>
          <div class="empty-state compact-empty" *ngIf="!jobs.length"><h3>No roles yet</h3></div>
          <ul class="dash-list" *ngIf="jobs.length">
            <li *ngFor="let j of jobs.slice(0,6)"><div><strong>{{j.title}}</strong><small>{{j.location || '—'}} · {{applicationsFor(j.id)}} applications</small></div><span class="pill" [ngClass]="j.status==='PUBLISHED'?'success':'neutral'">{{label(j.status)}}</span></li>
          </ul>
        </section>
      </div>
      <div class="card-grid">
        <article class="feature-card"><span class="feature-icon" aria-hidden="true">↗</span><h3>Hiring analytics</h3><p>Track offers and application trends, then export a PDF report.</p><a class="button secondary" routerLink="/analytics">Open analytics</a></article>
        <article class="feature-card"><span class="feature-icon" aria-hidden="true">◇</span><h3>Your plan</h3><p>Check your subscription and invoices.</p><a class="button secondary" routerLink="/subscriptions">Plans & billing</a></article>
        <article class="feature-card"><span class="feature-icon" aria-hidden="true">◉</span><h3>Notifications</h3><p>{{unread ? unread + ' unread updates.' : 'You are all caught up.'}}</p><a class="button secondary" routerLink="/notifications">Open inbox</a></article>
      </div>
    </ng-container>
  `
})
export class DashboardComponent implements OnInit {
  loading = true;
  applications: Application[] = [];
  interviews: Interview[] = [];
  cvs: CandidateCv[] = [];
  recommendations: JobRecommendation[] = [];
  jobs: Job[] = [];
  unread = 0;

  constructor(public readonly auth: AuthService, private readonly router: Router, private readonly recruitment: RecruitmentApiService,
              private readonly cvApi: CvApiService, private readonly interviewsApi: InterviewApiService, private readonly notifications: NotificationApiService) {}

  get isCandidate() { return this.auth.hasRole('CANDIDATE'); }
  get isRecruiter() { return this.auth.hasRole('RECRUITER'); }
  get firstName() { return this.auth.user()?.fullName?.trim().split(/\s+/)[0] || 'there'; }
  get greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  get upcoming() { const now = Date.now(); return this.interviews.filter(i => i.status === 'SCHEDULED' && new Date(i.scheduledAt).getTime() >= now).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)); }
  get activeApplications() { return this.applications.filter(a => ['PENDING', 'REVIEWING', 'INTERVIEW'].includes(a.status)).length; }
  get newApplications() { return this.applications.filter(a => a.status === 'PENDING').length; }
  get recentApplications() { return [...this.applications].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6); }
  count(list: {status: string}[], status: string) { return list.filter(x => x.status === status).length; }
  applicationsFor(jobId: string) { return this.applications.filter(a => a.jobId === jobId).length; }
  label(s: string) { return s.charAt(0) + s.slice(1).toLowerCase(); }
  statusClass(s: string) { return s === 'HIRED' || s === 'PUBLISHED' ? 'success' : s === 'INTERVIEW' ? 'warning' : s === 'REJECTED' || s === 'UNAVAILABLE' ? 'neutral' : ''; }

  ngOnInit() {
    if (this.auth.hasRole('PLATFORM_ADMINISTRATOR')) { void this.router.navigateByUrl('/admin'); return; }
    const unread$ = soft(this.notifications.unreadCount(), {unread: 0});
    if (this.isRecruiter) {
      forkJoin({ jobs: soft(this.recruitment.recruiterJobs(), [] as Job[]), applications: soft(this.recruitment.recruiterApplications(), [] as Application[]),
                 interviews: soft(this.interviewsApi.recruiter(), [] as Interview[]), unread: unread$ })
        .subscribe(r => { this.jobs = r.jobs; this.applications = r.applications; this.interviews = r.interviews; this.unread = r.unread.unread; this.loading = false; });
    } else {
      forkJoin({ applications: soft(this.recruitment.candidateApplications(), [] as Application[]), cvs: soft(this.cvApi.list(), [] as CandidateCv[]),
                 recommendations: soft(this.cvApi.recommendations(), [] as JobRecommendation[]), interviews: soft(this.interviewsApi.candidate(), [] as Interview[]), unread: unread$ })
        .subscribe(r => {
          this.applications = [...r.applications].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
          this.cvs = r.cvs.filter(c => c.status === 'ACTIVE'); this.recommendations = r.recommendations; this.interviews = r.interviews; this.unread = r.unread.unread; this.loading = false;
        });
    }
  }
}
