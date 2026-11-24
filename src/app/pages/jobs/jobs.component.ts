import {CommonModule} from '@angular/common';
import {Component, ElementRef, HostListener, OnInit, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {AuthService} from '../../core/auth.service';
import {Job} from '../../models/api.models';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {IconComponent} from '../../shared/icon.component';
import {DoorComponent} from '../../shared/door.component';
import {CONTRACT_TYPES, ago, hue, initials, isNew} from '../../shared/labels';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, DoorComponent],
  template: `
    <section class="board-hero" [class.inset]="auth.authenticated()">
      <div class="board-hero-inner">
        <div class="hero-copy">
          <h1>{{ auth.authenticated() ? 'Find jobs' : 'Find work that fits how you want to grow.' }}</h1>
          <p class="lede">{{ auth.authenticated() ? 'Open roles from companies hiring on SmartRecruit. Search by skill, city or contract.' : 'Open roles from hiring teams across Tunisia. Browse freely, then apply with your CV in a couple of clicks.' }}</p>
        </div>
        <sr-door />
        <form class="searchbar" role="search" (ngSubmit)="search()">
          <label><span>Role, skill or company <kbd aria-hidden="true" title="Press / to search">/</kbd></span>
            <input #queryInput name="q" [(ngModel)]="q" placeholder="e.g. Java developer" autocomplete="off" aria-keyshortcuts="/"></label>
          <label><span>Location</span>
            <input name="location" [(ngModel)]="location" placeholder="Tunis, Sfax, Remote…" autocomplete="off"></label>
          <label><span>Contract</span>
            <select name="contractType" [(ngModel)]="contractType" (ngModelChange)="search()">
              <option value="">Any contract</option>
              <option *ngFor="let type of contractTypes" [value]="type">{{ type }}</option>
            </select></label>
          <button class="btn btn-sun btn-lg" type="submit"><sr-icon name="search" />Search</button>
        </form>
        <div class="quick" role="group" aria-label="Filter by contract">
          <button type="button" *ngFor="let type of contractTypes" [attr.aria-pressed]="contractType === type"
                  (click)="contractType = contractType === type ? '' : type; search()">{{ type }}</button>
        </div>
      </div>
    </section>

    <section class="board" [class.inset]="auth.authenticated()" id="results" aria-live="polite">
      <div class="row between">
        <p class="muted" *ngIf="!loading && !errorMessage">
          <strong style="color:var(--ink)">{{ totalElements === 1 ? '1 open role' : totalElements + ' open roles' }}</strong>{{ hasFilters ? ' match your search' : '' }}
        </p>
        <button class="btn btn-quiet btn-sm" type="button" *ngIf="hasFilters" (click)="reset()"><sr-icon name="x" />Clear search</button>
      </div>

      <div class="guest-cta" *ngIf="!auth.authenticated()">
        <p><strong>Browsing as a guest.</strong> Create an account to apply and follow every step of your applications.</p>
        <a class="btn btn-primary btn-sm" routerLink="/login" [queryParams]="{mode: 'signup'}">Create an account</a>
      </div>

      <div class="alert error" role="alert" *ngIf="errorMessage">
        <p>{{ errorMessage }}</p><button class="btn btn-sm" type="button" (click)="load()">Try again</button>
      </div>

      <div class="job-list" *ngIf="loading">
        <div class="job" *ngFor="let s of [1,2,3,4]"><div class="skeleton" style="width:48px;height:48px;border-radius:24px 24px 8px 8px"></div>
          <div class="stack tight"><div class="skeleton line" style="width:40%"></div><div class="skeleton line" style="width:70%"></div></div><span></span></div>
      </div>

      <div class="job-list" *ngIf="!loading && jobs.length">
        <a class="job" *ngFor="let job of jobs; trackBy: trackJob" [routerLink]="['/jobs', job.id]">
          <span class="logo" aria-hidden="true" [attr.data-tone]="hue(job.businessName || job.title)">{{ initials(job.businessName || job.title) }}</span>
          <div style="min-width:0">
            <h3>{{ job.title }}</h3>
            <div class="meta" style="margin-top:4px">
              <span *ngIf="job.businessName"><sr-icon name="building" />{{ job.businessName }}</span>
              <span *ngIf="job.location"><sr-icon name="pin" />{{ job.location }}</span>
              <span *ngIf="job.contractType"><sr-icon name="briefcase" />{{ job.contractType }}</span>
            </div>
            <p class="excerpt">{{ job.description }}</p>
          </div>
          <div class="job-side">
            <span class="status ok" *ngIf="applied.has(job.id)">Applied</span>
            <span class="badge-new" *ngIf="!applied.has(job.id) && isNew(job.createdAt)">New</span>
            <small>{{ ago(job.createdAt) }}</small>
          </div>
        </a>
      </div>

      <div class="sheet empty" *ngIf="!loading && !errorMessage && !jobs.length">
        <span class="empty-mark"><sr-icon name="search" /></span>
        <h3>{{ hasFilters ? 'No roles match this search' : 'No open roles right now' }}</h3>
        <p>{{ hasFilters ? 'Try a broader keyword, another city, or any contract type.' : 'New roles are posted every week. Check back soon.' }}</p>
        <button class="btn" type="button" *ngIf="hasFilters" (click)="reset()">Clear search</button>
      </div>

      <nav class="pager" *ngIf="totalPages > 1" aria-label="Pages">
        <button class="btn btn-sm" type="button" [disabled]="page === 0" (click)="goToPage(page - 1)">Previous</button>
        <span class="small">Page {{ page + 1 }} of {{ totalPages }}</span>
        <button class="btn btn-sm" type="button" [disabled]="page + 1 >= totalPages" (click)="goToPage(page + 1)">Next</button>
      </nav>
    </section>
  `
})
export class JobsComponent implements OnInit {
  readonly contractTypes = CONTRACT_TYPES;
  readonly initials = initials;
  readonly ago = ago;
  readonly hue = hue;
  readonly isNew = isNew;
  @ViewChild('queryInput') queryInput?: ElementRef<HTMLInputElement>;
  q = '';
  location = '';
  contractType = '';
  jobs: Job[] = [];
  applied = new Set<string>();
  loading = true;
  errorMessage = '';
  page = 0;
  totalElements = 0;
  totalPages = 0;
  private readonly pageSize = 12;

  constructor(private readonly api: RecruitmentApiService, public readonly auth: AuthService,
              private readonly router: Router, private readonly route: ActivatedRoute) {}

  /** "/" jumps to the search box, unless the person is already typing somewhere. */
  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
    event.preventDefault();
    this.queryInput?.nativeElement.focus();
  }

  get hasFilters() { return !!(this.q.trim() || this.location.trim() || this.contractType); }

  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    this.q = params.get('q') ?? '';
    this.location = params.get('location') ?? '';
    this.contractType = params.get('contract') ?? '';
    this.page = Number(params.get('page') ?? 0) || 0;
    if (this.auth.hasRole('CANDIDATE')) {
      this.api.candidateApplications().subscribe({next: items => this.applied = new Set(items.map(item => item.jobId)), error: () => undefined});
    }
    this.load();
  }

  search() { this.page = 0; this.load(); }
  reset() { this.q = ''; this.location = ''; this.contractType = ''; this.search(); }
  goToPage(page: number) { this.page = page; this.load(); document.getElementById('results')?.scrollIntoView({behavior: 'smooth'}); }
  trackJob(_: number, job: Job) { return job.id; }

  load() {
    this.loading = true;
    this.errorMessage = '';
    // keep the search in the URL so it can be shared and survives a refresh
    void this.router.navigate([], {relativeTo: this.route, replaceUrl: true, queryParams: {
      q: this.q.trim() || null, location: this.location.trim() || null, contract: this.contractType || null, page: this.page || null}});
    this.api.jobs(this.q.trim(), this.location.trim(), this.contractType, this.page, this.pageSize).subscribe({
      next: result => { this.jobs = result.content ?? []; this.totalElements = result.totalElements ?? this.jobs.length; this.totalPages = result.totalPages ?? 0; this.loading = false; },
      error: error => { this.errorMessage = apiError(error, 'Open roles could not be loaded.'); this.jobs = []; this.totalElements = 0; this.totalPages = 0; this.loading = false; }
    });
  }
}
