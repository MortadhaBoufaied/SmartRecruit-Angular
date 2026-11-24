import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {AuthService} from '../../core/auth.service';
import {Job} from '../../models/api.models';
import {ApplyBoxComponent} from '../../shared/apply-box.component';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {IconComponent} from '../../shared/icon.component';
import {ago, hue, initials, isNew} from '../../shared/labels';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, ApplyBoxComponent],
  template: `
    <div class="page" [class.has-apply-bar]="showApplyBar" [style.padding]="auth.authenticated() ? null : '28px clamp(16px,4vw,48px) 60px'">
      <a routerLink="/jobs" class="row small" style="text-decoration:none"><sr-icon name="back" />All jobs</a>

      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack">
        <div class="skeleton line" style="width:30%"></div><div class="skeleton line" style="width:60%"></div><div class="skeleton block"></div></div></div>

      <div class="sheet empty" *ngIf="!loading && error">
        <span class="empty-mark"><sr-icon name="briefcase" /></span>
        <h3>{{ notFound ? 'This role is no longer open' : 'This role could not be loaded' }}</h3>
        <p>{{ notFound ? 'The company closed or removed it. Similar roles may still be open.' : error }}</p>
        <a class="btn btn-primary" routerLink="/jobs">See open roles</a>
      </div>

      <div class="grid aside" *ngIf="job as j">
        <article class="sheet">
          <header class="sheet-pad stack job-head" style="gap:14px;border-bottom:1px solid var(--line)">
            <div class="row" style="gap:14px;align-items:flex-start">
              <span class="logo lg" aria-hidden="true" [attr.data-tone]="hue(j.businessName || j.title)">{{ initials(j.businessName || j.title) }}</span>
              <div class="grow stack tight">
                <h1 style="font-size:clamp(1.5rem,2.4vw,2rem)">{{ j.title }}</h1>
                <div class="row"><p *ngIf="j.businessName" style="font-weight:600">{{ j.businessName }}</p><span class="badge-new" *ngIf="isNew(j.createdAt)">New</span></div>
              </div>
            </div>
            <div class="meta">
              <span *ngIf="j.location"><sr-icon name="pin" />{{ j.location }}</span>
              <span *ngIf="j.contractType"><sr-icon name="briefcase" />{{ j.contractType }}</span>
              <span><sr-icon name="clock" />Posted {{ ago(j.createdAt) }}</span>
            </div>
          </header>
          <div class="sheet-pad">
            <h2 style="font-size:1.05rem;margin-bottom:10px">About the role</h2>
            <div class="prose"><p>{{ j.description }}</p></div>
          </div>
        </article>

        <aside class="stack" style="position:sticky;top:76px">
          <section class="sheet" aria-labelledby="apply-title" style="scroll-margin-top:90px">
            <div class="sheet-pad stack">
              <h2 id="apply-title">Apply</h2>
              <sr-apply-box [job]="j" [applied]="applied" (appliedChange)="applied = $event" />
            </div>
          </section>

          <section class="sheet" *ngIf="j.businessName" aria-labelledby="company-title">
            <div class="sheet-pad stack">
              <h2 id="company-title" style="font-size:1.05rem">About {{ j.businessName }}</h2>
              <p *ngIf="j.businessDescription">{{ j.businessDescription }}</p>
              <div class="meta" style="display:grid;gap:6px">
                <span *ngIf="j.businessIndustry"><sr-icon name="briefcase" />{{ j.businessIndustry }}</span>
                <span *ngIf="j.businessCity || j.businessCountry"><sr-icon name="pin" />{{ j.businessCity }}{{ j.businessCity && j.businessCountry ? ', ' : '' }}{{ j.businessCountry }}</span>
                <a *ngIf="j.businessWebsite" [href]="website(j.businessWebsite)" target="_blank" rel="noopener"><sr-icon name="globe" />{{ j.businessWebsite.replace('https://', '').replace('http://', '') }}</a>
              </div>
            </div>
          </section>

          <button class="btn btn-quiet btn-sm" type="button" (click)="share()" style="justify-self:start">
            <sr-icon [name]="copied ? 'check' : 'external'" />{{ copied ? 'Link copied' : 'Copy link to this role' }}</button>
        </aside>
      </div>

      <!-- phones: the apply action stays in reach while reading the description -->
      <div class="apply-bar" *ngIf="showApplyBar && job as j">
        <div class="grow"><strong>{{ j.title }}</strong><small>{{ j.businessName || j.location }}</small></div>
        <a class="btn btn-primary" *ngIf="!auth.authenticated()" routerLink="/login" [queryParams]="{returnUrl: '/jobs/' + j.id}">Sign in to apply</a>
        <button class="btn btn-primary" type="button" *ngIf="auth.authenticated()" (click)="toApply()">Apply</button>
      </div>
    </div>
  `
})
export class JobDetailComponent implements OnInit {
  readonly initials = initials;
  readonly ago = ago;
  readonly hue = hue;
  readonly isNew = isNew;
  id = '';
  job: Job | null = null;
  loading = true;
  notFound = false;
  error = '';
  applied = false;
  copied = false;

  constructor(private readonly route: ActivatedRoute, private readonly api: RecruitmentApiService,
              public readonly auth: AuthService) {}

  /** Guests and candidates who have not applied yet. */
  get showApplyBar() { return !!this.job && !this.applied && (!this.auth.authenticated() || this.auth.hasRole('CANDIDATE')); }

  toApply() {
    document.getElementById('apply')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    setTimeout(() => document.getElementById('apply-cv-' + this.id)?.focus({preventScroll: true}), 400);
  }

  ngOnInit() {
    this.route.paramMap.subscribe(params => { this.id = params.get('id') ?? ''; this.load(); });
  }

  load() {
    this.loading = true; this.error = ''; this.notFound = false; this.job = null;
    this.api.job(this.id).subscribe({
      next: job => { this.job = job; this.loading = false; document.title = `${job.title} · SmartRecruit`; },
      error: error => { this.loading = false; this.notFound = error.status === 404 || error.status === 400; this.error = apiError(error, 'This role could not be loaded.'); }
    });
    if (this.auth.hasRole('CANDIDATE')) {
      this.api.candidateApplications().subscribe({next: apps => this.applied = apps.some(a => a.jobId === this.id), error: () => undefined});
    }
  }

  share() {
    navigator.clipboard?.writeText(window.location.href).then(() => { this.copied = true; setTimeout(() => this.copied = false, 2500); }).catch(() => undefined);
  }

  website(url: string) { return /^https?:\/\//i.test(url) ? url : `https://${url}`; }
}
