import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { CandidateCv, Job } from '../../models/api.models';
import { CvApiService } from '../../services/cv-api.service';
import { RecruitmentApiService } from '../../services/recruitment-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="public-shell" [class.in-app]="auth.authenticated()">
      <header class="public-header" *ngIf="!auth.authenticated()">
        <a class="brand" routerLink="/jobs"><i class="brand-mark">SR</i><span class="brand-copy"><span class="brand-name">SmartRecruit</span><small class="brand-caption">Find work that fits</small></span></a>
        <nav class="public-nav"><a routerLink="/jobs">Explore roles</a><a class="button secondary" routerLink="/login" [queryParams]="{returnUrl: '/jobs/' + id}">Sign in</a><a class="button primary" routerLink="/login" [queryParams]="{mode:'signup'}">Create account</a></nav>
      </header>

      <main class="job-detail-page">
        <a class="text-link back-link" routerLink="/jobs">← All opportunities</a>
        <div class="state" *ngIf="loading"><span class="loading-dots" aria-hidden="true"></span>Loading this role…</div>
        <div class="empty-state" *ngIf="!loading && notFound"><div class="empty-illustration" aria-hidden="true">⌕</div><h3>This role is no longer available</h3><p>It may have been filled or closed by the hiring team.</p><a class="button primary" routerLink="/jobs">Browse open roles</a></div>
        <div class="alert-error" role="alert" *ngIf="error && !notFound"><span>{{error}}</span><button class="secondary" type="button" (click)="load()">Try again</button></div>

        <div class="job-detail-layout" *ngIf="!loading && job">
          <article class="panel job-detail-main">
            <div class="job-detail-head">
              <span class="job-company-mark large" aria-hidden="true">{{(job.businessName || job.title).slice(0,1).toUpperCase()}}</span>
              <div><span class="eyebrow">{{job.businessName || 'Hiring team'}}</span><h1>{{job.title}}</h1>
                <div class="job-facts"><span>⌖ {{job.location || 'Location not specified'}}</span><span>◷ {{job.contractType || 'Employment type not specified'}}</span><span *ngIf="job.publishedAt">Posted {{job.publishedAt | date:'mediumDate'}}</span><span *ngIf="job.expiresAt" class="deadline">Apply before {{job.expiresAt | date:'mediumDate'}}</span></div>
              </div>
            </div>
            <section><h2>About the role</h2><p class="job-description">{{job.description}}</p></section>
            <section *ngIf="job.businessName" class="company-block"><h2>About {{job.businessName}}</h2>
              <p>{{job.businessDescription || 'This organization hires through SmartRecruit.'}}</p>
              <div class="business-meta"><span *ngIf="job.businessIndustry">{{job.businessIndustry}}</span><span *ngIf="job.businessCity || job.businessCountry">{{job.businessCity}}{{job.businessCity && job.businessCountry ? ', ' : ''}}{{job.businessCountry}}</span><a *ngIf="job.businessWebsite" [href]="website(job.businessWebsite)" target="_blank" rel="noopener noreferrer">Website ↗</a></div>
            </section>
          </article>

          <aside class="panel apply-panel" aria-label="Apply">
            <ng-container *ngIf="auth.hasRole('CANDIDATE'); else notCandidate">
              <div *ngIf="applied" class="applied-state"><div class="empty-illustration" aria-hidden="true">✓</div><h2>Application sent</h2><p>Follow its progress from your applications. You’ll be notified when the team responds.</p><a class="button primary wide" routerLink="/applications">View my applications</a></div>
              <form *ngIf="!applied" class="form-stack" (ngSubmit)="apply()">
                <div><span class="eyebrow">APPLY</span><h2>Apply for this role</h2><p class="muted">The hiring team receives your CV, your name and your email.</p></div>
                <ng-container *ngIf="cvs.length; else noCv">
                  <label>Your CV<select name="cv" [(ngModel)]="cvId" required><option *ngFor="let cv of cvs" [value]="cv.id">{{cv.originalFilename}} · {{cv.uploadedAt | date:'mediumDate'}}</option></select></label>
                  <label>Message to the hiring team <span class="input-hint">Optional</span><textarea name="message" [(ngModel)]="message" maxlength="2000" rows="6" placeholder="Why this role, what you would bring, when you can start…"></textarea><small class="input-hint">{{message.length}}/2000</small></label>
                  <button class="primary wide" type="submit" [disabled]="applying || !cvId">{{applying ? 'Sending…' : 'Send application'}}</button>
                </ng-container>
                <ng-template #noCv><div class="alert-info">Upload a CV first — it only takes a minute.</div><a class="button primary wide" routerLink="/cvs">Open CV Studio</a></ng-template>
                <div class="alert-error" role="alert" *ngIf="applyError"><span>{{applyError}}</span></div>
              </form>
            </ng-container>
            <ng-template #notCandidate>
              <ng-container *ngIf="!auth.authenticated()"><span class="eyebrow">INTERESTED?</span><h2>Sign in to apply</h2><p class="muted">Create a free candidate account, upload your CV and apply in a few clicks.</p>
                <a class="button primary wide" routerLink="/login" [queryParams]="{returnUrl: '/jobs/' + id}">Sign in to apply</a><a class="button secondary wide" routerLink="/login" [queryParams]="{mode:'signup', returnUrl: '/jobs/' + id}">Create an account</a></ng-container>
              <ng-container *ngIf="auth.authenticated()"><span class="eyebrow">PREVIEW</span><h2>Candidate view</h2><p class="muted">This is how candidates see the role. Only candidate accounts can apply.</p></ng-container>
            </ng-template>
            <button class="link-button share" type="button" (click)="share()">{{copied ? 'Link copied ✓' : 'Copy link to this role'}}</button>
          </aside>
        </div>
      </main>
    </div>
  `
})
export class JobDetailComponent implements OnInit {
  id = '';
  job: Job | null = null;
  cvs: CandidateCv[] = [];
  cvId = '';
  message = '';
  loading = true; notFound = false; error = '';
  applied = false; applying = false; applyError = ''; copied = false;

  constructor(private readonly route: ActivatedRoute, private readonly api: RecruitmentApiService, private readonly cvApi: CvApiService, public readonly auth: AuthService) {}

  ngOnInit() {
    this.route.paramMap.subscribe(params => { this.id = params.get('id') ?? ''; this.load(); });
    if (this.auth.hasRole('CANDIDATE')) {
      this.cvApi.list().subscribe({ next: items => { this.cvs = items.filter(cv => cv.status === 'ACTIVE'); this.cvId = this.cvs[0]?.id ?? ''; }, error: () => undefined });
    }
  }

  load() {
    this.loading = true; this.error = ''; this.notFound = false;
    this.api.job(this.id).subscribe({
      next: job => { this.job = job; this.loading = false; document.title = `${job.title} · SmartRecruit`; },
      error: error => { this.loading = false; this.notFound = error.status === 404 || error.status === 400; this.error = apiError(error, 'This role could not be loaded.'); }
    });
    if (this.auth.hasRole('CANDIDATE')) this.api.candidateApplications().subscribe({ next: apps => this.applied = apps.some(a => a.jobId === this.id), error: () => undefined });
  }

  apply() {
    if (!this.cvId || this.applying) return;
    this.applying = true; this.applyError = '';
    this.api.apply(this.id, this.cvId, this.message.trim()).subscribe({
      next: () => { this.applying = false; this.applied = true; },
      error: error => { this.applying = false; this.applyError = apiError(error, 'Your application could not be sent.'); if (/already applied/i.test(this.applyError)) this.applied = true; }
    });
  }

  share() { navigator.clipboard?.writeText(window.location.href).then(() => { this.copied = true; setTimeout(() => this.copied = false, 2500); }).catch(() => undefined); }
  website(url: string) { return /^https?:\/\//i.test(url) ? url : `https://${url}`; }
}
