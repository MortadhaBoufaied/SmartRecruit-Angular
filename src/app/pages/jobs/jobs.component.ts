import {CommonModule} from '@angular/common';
import {Component, ElementRef, HostListener, OnInit, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {AuthService} from '../../core/auth.service';
import {Job} from '../../models/api.models';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {ApplyBoxComponent} from '../../shared/apply-box.component';
import {IconComponent} from '../../shared/icon.component';
import {CONTRACT_TYPES, ago, hue, initials, isNew} from '../../shared/labels';

const CITIES = ['Tunis', 'Sfax', 'Sousse', 'Djerba', 'Remote'];

interface Group { label: string; jobs: Job[]; }

/**
 * The public job timeline: search on top, filters on the left, roles grouped by date in the middle and
 * a live preview of the selected role on the right, so people read and apply without leaving the list.
 * On narrow screens the preview is skipped and a role opens its own page.
 */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, ApplyBoxComponent],
  template: `
    <section class="board-top" [class.inset]="auth.authenticated()">
      <div class="board-top-inner">
        <div class="board-title">
          <h1>{{ auth.authenticated() ? 'Find jobs' : 'Jobs in Tunisia' }}</h1>
          <p>{{ loading ? 'Loading open roles…' : (totalElements === 1 ? '1 open role' : totalElements + ' open roles') }}{{ hasFilters ? ' match your search' : ' from companies hiring now' }}</p>
        </div>
        <form class="search" role="search" (ngSubmit)="search()">
          <label class="search-field grow">
            <sr-icon name="search" />
            <span class="sr-only">Role, skill or company</span>
            <input #queryInput name="q" [(ngModel)]="q" placeholder="Role, skill or company" autocomplete="off" aria-keyshortcuts="/">
            <kbd aria-hidden="true" title="Press / to search">/</kbd>
          </label>
          <label class="search-field city">
            <sr-icon name="pin" />
            <span class="sr-only">City</span>
            <input name="location" [(ngModel)]="location" placeholder="City or Remote" autocomplete="off">
          </label>
          <button class="btn btn-sun" type="submit">Search</button>
        </form>
      </div>
    </section>

    <div class="board3" [class.inset]="auth.authenticated()">
      <!-- ============ filters -->
      <aside class="filters" aria-label="Filters">
        <fieldset class="filter-group">
          <legend>Contract</legend>
          <label class="choice"><input type="radio" name="contract" value="" [(ngModel)]="contractType" (ngModelChange)="search()"><span>Any contract</span></label>
          <label class="choice" *ngFor="let type of contractTypes">
            <input type="radio" name="contract" [value]="type" [(ngModel)]="contractType" (ngModelChange)="search()"><span>{{ type }}</span></label>
        </fieldset>
        <fieldset class="filter-group">
          <legend>City</legend>
          <div class="city-chips">
            <button type="button" *ngFor="let city of cities" [attr.aria-pressed]="sameCity(city)" (click)="pickCity(city)">{{ city }}</button>
          </div>
        </fieldset>
        <button class="link-btn" type="button" *ngIf="hasFilters" (click)="reset()">Clear all filters</button>

        <div class="filters-note" *ngIf="!auth.authenticated()">
          <strong>New here?</strong>
          <p>Browse freely. To apply, create a free account: one CV, a few clicks, and you follow every step.</p>
          <a class="btn btn-primary btn-sm" routerLink="/login" [queryParams]="{mode: 'signup'}">Create an account</a>
        </div>
      </aside>

      <!-- ============ timeline -->
      <section class="timeline" id="results" aria-label="Open roles" aria-live="polite" [attr.aria-busy]="loading">
        <div class="alert error" role="alert" *ngIf="errorMessage">
          <p>{{ errorMessage }}</p><button class="btn btn-sm" type="button" (click)="load()">Try again</button>
        </div>

        <div class="stack tight" *ngIf="loading">
          <div class="post" *ngFor="let s of [1,2,3,4,5]"><span class="skeleton" style="width:40px;height:40px;border-radius:20px 20px 8px 8px"></span>
            <div class="stack tight grow"><div class="skeleton line" style="width:55%"></div><div class="skeleton line" style="width:35%"></div></div></div>
        </div>

        <ng-container *ngIf="!loading && jobs.length">
          <section class="day-group" *ngFor="let group of groups; trackBy: trackGroup" [attr.aria-label]="group.label">
            <h2 class="day-label">{{ group.label }}</h2>
            <a class="post" *ngFor="let job of group.jobs; trackBy: trackJob" [routerLink]="['/jobs', job.id]"
               [class.selected]="job.id === selected?.id" [attr.aria-current]="job.id === selected?.id ? 'true' : null"
               (click)="select(job, $event)">
              <span class="logo md" aria-hidden="true" [attr.data-tone]="hue(job.businessName || job.title)">{{ initials(job.businessName || job.title) }}</span>
              <span class="post-main">
                <strong class="post-title">{{ job.title }}</strong>
                <span class="post-company">{{ job.businessName || 'Company' }}<ng-container *ngIf="job.location"> · {{ job.location }}</ng-container></span>
                <span class="post-tags">
                  <span class="tag" *ngIf="job.contractType">{{ job.contractType }}</span>
                  <span class="status ok" *ngIf="applied.has(job.id)">Applied</span>
                  <span class="badge-new" *ngIf="!applied.has(job.id) && isNew(job.createdAt)">New</span>
                </span>
              </span>
              <small class="post-when">{{ ago(job.createdAt) }}</small>
            </a>
          </section>
        </ng-container>

        <div class="sheet empty" *ngIf="!loading && !errorMessage && !jobs.length">
          <span class="empty-mark"><sr-icon name="search" /></span>
          <h3>{{ hasFilters ? 'No roles match this search' : 'No open roles right now' }}</h3>
          <p>{{ hasFilters ? 'Try a broader keyword, another city, or any contract type.' : 'New roles are posted every week. Check back soon.' }}</p>
          <button class="btn" type="button" *ngIf="hasFilters" (click)="reset()">Clear all filters</button>
        </div>

        <nav class="pager" *ngIf="totalPages > 1" aria-label="Pages">
          <button class="btn btn-sm" type="button" [disabled]="page === 0" (click)="goToPage(page - 1)"><sr-icon name="back" />Newer</button>
          <span class="small">Page {{ page + 1 }} of {{ totalPages }}</span>
          <button class="btn btn-sm" type="button" [disabled]="page + 1 >= totalPages" (click)="goToPage(page + 1)">Older<sr-icon name="arrow" /></button>
        </nav>
      </section>

      <!-- ============ preview -->
      <aside class="preview" aria-label="Selected role">
        <article class="sheet preview-card" *ngIf="selected as j; else nothingSelected">
          <header class="preview-head">
            <div class="row" style="gap:14px;align-items:flex-start;flex-wrap:nowrap">
              <span class="logo lg" aria-hidden="true" [attr.data-tone]="hue(j.businessName || j.title)">{{ initials(j.businessName || j.title) }}</span>
              <div class="grow stack tight">
                <h2 class="preview-title">{{ j.title }}</h2>
                <span style="font-weight:600">{{ j.businessName }}</span>
                <div class="meta">
                  <span *ngIf="j.location"><sr-icon name="pin" />{{ j.location }}</span>
                  <span *ngIf="j.contractType"><sr-icon name="briefcase" />{{ j.contractType }}</span>
                  <span><sr-icon name="clock" />{{ ago(j.createdAt) }}</span>
                </div>
              </div>
            </div>
          </header>
          <div class="preview-body">
            <sr-apply-box [job]="j" [applied]="applied.has(j.id)" (appliedChange)="markApplied(j)" />
            <section class="stack tight">
              <h3>About the role</h3>
              <div class="prose"><p>{{ j.description }}</p></div>
            </section>
            <section class="stack tight" *ngIf="j.businessName">
              <h3>About {{ j.businessName }}</h3>
              <p *ngIf="j.businessDescription">{{ j.businessDescription }}</p>
              <div class="meta">
                <span *ngIf="j.businessIndustry"><sr-icon name="building" />{{ j.businessIndustry }}</span>
                <span *ngIf="j.businessCity"><sr-icon name="pin" />{{ j.businessCity }}</span>
              </div>
            </section>
            <a class="btn btn-quiet btn-sm" [routerLink]="['/jobs', j.id]" style="justify-self:start"><sr-icon name="external" />Open the full page</a>
          </div>
        </article>
        <ng-template #nothingSelected>
          <div class="sheet empty preview-empty" *ngIf="!loading">
            <span class="empty-mark"><sr-icon name="briefcase" /></span>
            <h3>Pick a role to read it here</h3>
            <p>Its description, the company and the Apply button appear in this panel.</p>
          </div>
        </ng-template>
      </aside>
    </div>
  `
})
export class JobsComponent implements OnInit {
  readonly contractTypes = CONTRACT_TYPES;
  readonly cities = CITIES;
  readonly initials = initials;
  readonly ago = ago;
  readonly hue = hue;
  readonly isNew = isNew;
  @ViewChild('queryInput') queryInput?: ElementRef<HTMLInputElement>;
  q = '';
  location = '';
  contractType = '';
  jobs: Job[] = [];
  groups: Group[] = [];
  selected: Job | null = null;
  applied = new Set<string>();
  loading = true;
  errorMessage = '';
  page = 0;
  totalElements = 0;
  totalPages = 0;
  private wantedId = '';
  private readonly pageSize = 15;

  constructor(private readonly api: RecruitmentApiService, public readonly auth: AuthService,
              private readonly router: Router, private readonly route: ActivatedRoute) {}

  get hasFilters() { return !!(this.q.trim() || this.location.trim() || this.contractType); }
  /** The preview pane is shown next to the list. */
  private get wide() { return typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches; }

  /** "/" jumps to the search box, unless the person is already typing somewhere. */
  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
    event.preventDefault();
    this.queryInput?.nativeElement.focus();
  }

  /** When the window grows wide enough for the preview pane, fill it with the first role. */
  @HostListener('window:resize')
  onResize() {
    if (this.wide && !this.selected && !this.loading && this.groups.length) this.selected = this.groups[0].jobs[0] ?? null;
  }

  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    this.q = params.get('q') ?? '';
    this.location = params.get('location') ?? '';
    this.contractType = params.get('contract') ?? '';
    this.page = Number(params.get('page') ?? 0) || 0;
    this.wantedId = params.get('job') ?? '';
    if (this.auth.hasRole('CANDIDATE')) {
      this.api.candidateApplications().subscribe({next: items => this.applied = new Set(items.map(item => item.jobId)), error: () => undefined});
    }
    this.load();
  }

  search() { this.page = 0; this.wantedId = ''; this.load(); }
  reset() { this.q = ''; this.location = ''; this.contractType = ''; this.search(); }
  sameCity(city: string) { return this.location.trim().toLowerCase() === city.toLowerCase(); }
  pickCity(city: string) { this.location = this.sameCity(city) ? '' : city; this.search(); }
  goToPage(page: number) { this.page = page; this.wantedId = ''; this.load(); document.getElementById('results')?.scrollIntoView({behavior: 'smooth'}); }
  trackJob(_: number, job: Job) { return job.id; }
  trackGroup(_: number, group: Group) { return group.label; }
  markApplied(job: Job) { this.applied = new Set(this.applied).add(job.id); }

  /** Wide screens: show the role in the preview pane. Narrow screens: follow the link to the role's page. */
  select(job: Job, event: MouseEvent) {
    if (!this.wide || event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) return;
    event.preventDefault();
    this.selected = job;
    this.wantedId = job.id;
    this.syncUrl();
  }

  load() {
    this.loading = true;
    this.errorMessage = '';
    this.syncUrl();
    this.api.jobs(this.q.trim(), this.location.trim(), this.contractType, this.page, this.pageSize).subscribe({
      next: result => {
        this.jobs = result.content ?? [];
        this.totalElements = result.totalElements ?? this.jobs.length;
        this.totalPages = result.totalPages ?? 0;
        this.groups = this.groupByDay(this.jobs);
        this.selected = this.jobs.find(j => j.id === this.wantedId) ?? (this.wide ? this.groups[0]?.jobs[0] ?? null : null);
        this.loading = false;
        this.syncUrl();
      },
      error: error => {
        this.errorMessage = apiError(error, 'Open roles could not be loaded.');
        this.jobs = []; this.groups = []; this.selected = null; this.totalElements = 0; this.totalPages = 0; this.loading = false;
      }
    });
  }

  /** Keeps the search and the selected role in the URL, so it can be shared and survives a refresh. */
  private syncUrl() {
    void this.router.navigate([], {relativeTo: this.route, replaceUrl: true, queryParams: {
      q: this.q.trim() || null, location: this.location.trim() || null, contract: this.contractType || null,
      page: this.page || null, job: this.selected?.id || this.wantedId || null}});
  }

  /** Timeline sections: Today, Yesterday, This week, Earlier. */
  private groupByDay(jobs: Job[]): Group[] {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const day = 86400000;
    const label = (iso: string) => {
      const t = new Date(iso).getTime();
      if (t >= start.getTime()) return 'Today';
      if (t >= start.getTime() - day) return 'Yesterday';
      if (t >= start.getTime() - 6 * day) return 'This week';
      return 'Earlier';
    };
    const groups: Group[] = [];
    for (const job of [...jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      const name = label(job.createdAt);
      const group = groups.find(g => g.label === name);
      if (group) group.jobs.push(job); else groups.push({label: name, jobs: [job]});
    }
    return groups;
  }
}
