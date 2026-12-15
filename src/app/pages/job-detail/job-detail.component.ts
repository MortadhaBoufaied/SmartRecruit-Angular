import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {AuthService} from '../../core/auth.service';
import {Job} from '../../models/api.models';
import {ApplyBoxComponent} from '../../shared/apply-box.component';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {IconComponent} from '../../shared/icon.component';
import {ago, hue, initials} from '../../shared/labels';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, ApplyBoxComponent],
  template: `
    <div class="page" [class.has-apply-bar]="showApplyBar" [style.padding]="auth.authenticated() ? null : '28px clamp(16px,4vw,48px) 60px'">
      <nav class="crumbs" aria-label="Breadcrumb">
        <a routerLink="/jobs"><sr-icon name="back" />Jobs</a>
        <ng-container *ngIf="job as j">
          <a *ngIf="j.businessName" routerLink="/jobs" [queryParams]="{q: j.businessName}">{{ j.businessName }}</a>
          <span aria-current="page">{{ j.title }}</span>
        </ng-container>
      </nav>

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
          <header class="sheet-pad stack job-head" style="gap:12px;border-bottom:1px solid var(--line)">
            <div class="feed-author">
              <img class="feed-avatar" *ngIf="j.authorAvatarUrl" [src]="j.authorAvatarUrl" alt="">
              <span class="logo lg feed-avatar" *ngIf="!j.authorAvatarUrl" aria-hidden="true" [attr.data-tone]="hue(j.businessName || j.title)">{{ initials(j.authorName || j.businessName || j.title) }}</span>
              <span class="feed-byline"><strong>{{ j.authorName || j.businessName || 'Company' }}</strong><small>{{ j.authorHeadline || j.businessIndustry || 'Hiring team' }}</small><small>{{ ago(j.createdAt) }}</small></span>
            </div>
            <p class="feed-copy" [class.clamped]="!expandedCopy && postText(j).length > 220">{{ postText(j) }}</p>
            <button class="feed-more" type="button" *ngIf="postText(j).length > 220" (click)="expandedCopy = !expandedCopy">{{ expandedCopy ? 'see less' : '…see more' }}</button>
            <div class="feed-role">
              <h1 class="post-title">{{ j.title }}</h1>
              <span class="post-company">{{ j.businessName || 'Company' }}<ng-container *ngIf="j.location"> · {{ j.location }}</ng-container><ng-container *ngIf="j.contractType"> · {{ j.contractType }}</ng-container></span>
              <span class="post-company" *ngIf="j.applicationCount != null">{{ j.applicationCount }} applicants</span>
            </div>
            <img class="feed-image" *ngIf="j.imageUrl" [src]="j.imageUrl" alt="Job post image">
          </header>
          <div class="sheet-pad feed-footer">
            <button class="feed-action" type="button" [attr.aria-pressed]="saved" (click)="toggleSaved()">{{ saved ? 'Saved' : 'Save' }}</button>
            <button class="feed-apply" type="button" *ngIf="!auth.hasRole('PLATFORM_ADMINISTRATOR')" (click)="toApply()">Apply</button>
          </div>
          <div class="sheet-pad">
            <h2 style="font-size:1.05rem;margin-bottom:10px">About the role</h2>
            <div class="prose"><p>{{ j.description }}</p></div>
          </div>
        </article>

        <aside class="stack" style="position:sticky;top:76px">
          <section class="sheet" aria-labelledby="apply-title" style="scroll-margin-top:90px" *ngIf="!auth.hasRole('PLATFORM_ADMINISTRATOR')">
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

          <section class="sheet" *ngIf="similar.length" aria-labelledby="similar-title">
            <div class="sheet-pad stack" style="gap:4px">
              <h2 id="similar-title" style="font-size:1.05rem;margin-bottom:6px">Similar roles</h2>
              <a class="similar" *ngFor="let s of similar" [routerLink]="['/jobs', s.id]">
                <span class="logo sm" aria-hidden="true" [attr.data-tone]="hue(s.businessName || s.title)">{{ initials(s.businessName || s.title) }}</span>
                <span class="grow"><strong>{{ s.title }}</strong><small>{{ s.businessName }}{{ s.businessName && s.location ? ', ' : '' }}{{ s.location }}</small></span>
              </a>
            </div>
          </section>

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
  id = '';
  job: Job | null = null;
  loading = true;
  notFound = false;
  error = '';
  applied = false;
  saved = false;
  expandedCopy = false;
  similar: Job[] = [];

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
      next: job => {
        this.job = job;
        try { this.saved = new Set(JSON.parse(localStorage.getItem('smartrecruit:saved-jobs') || '[]')).has(job.id); } catch { this.saved = false; }
        this.loading = false; document.title = `${job.title} · SmartRecruit`; this.findSimilar(job);
      },
      error: error => { this.loading = false; this.notFound = error.status === 404 || error.status === 400; this.error = apiError(error, 'This role could not be loaded.'); }
    });
    if (this.auth.hasRole('CANDIDATE')) {
      this.api.candidateApplications().subscribe({next: apps => this.applied = apps.some(a => a.jobId === this.id), error: () => undefined});
    }
  }

  /** Same company or same kind of contract first, then the closest titles. */
  private findSimilar(job: Job) {
    this.similar = [];
    const words = new Set(job.title.toLowerCase().split(/[^a-z0-9+#]+/).filter(w => w.length > 2));
    this.api.jobs('', '', '', 0, 40).subscribe({
      next: page => {
        const score = (j: Job) => (j.businessName && j.businessName === job.businessName ? 3 : 0) + (j.contractType === job.contractType ? 1 : 0)
          + j.title.toLowerCase().split(/[^a-z0-9+#]+/).filter(w => words.has(w)).length * 2;
        this.similar = page.content.filter(j => j.id !== job.id).map(j => ({j, s: score(j)}))
          .filter(x => x.s > 1).sort((a, b) => b.s - a.s).slice(0, 4).map(x => x.j);
      },
      error: () => undefined
    });
  }

  toggleSaved() {
    if (!this.job) return;
    let ids = new Set<string>();
    try { ids = new Set(JSON.parse(localStorage.getItem('smartrecruit:saved-jobs') || '[]')); } catch { /* Start with an empty saved list. */ }
    this.saved = !ids.has(this.job.id);
    this.saved ? ids.add(this.job.id) : ids.delete(this.job.id);
    try { localStorage.setItem('smartrecruit:saved-jobs', JSON.stringify([...ids])); } catch { /* Keep this page session usable when storage is unavailable. */ }
  }

  postText(job: Job) { return job.postText || job.description || ''; }

  website(url: string) { return /^https?:\/\//i.test(url) ? url : `https://${url}`; }
}
