import {CommonModule} from '@angular/common';
import {Component, ElementRef, HostListener, OnInit, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {AuthService} from '../../core/auth.service';
import {Job} from '../../models/api.models';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {AdminAiApiService} from '../../services/admin-ai-api.service';
import {CvApiService} from '../../services/cv-api.service';
import {ApplyBoxComponent} from '../../shared/apply-box.component';
import {IconComponent} from '../../shared/icon.component';
import {CONTRACT_TYPES, ago, hue, initials} from '../../shared/labels';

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

        <div class="filters-note" *ngIf="auth.hasRole('PLATFORM_ADMINISTRATOR')">
          <strong>Test job matching</strong>
          <p>Upload a CV to see which jobs fit this profile best.</p>
          <input type="file" accept=".pdf,.doc,.docx" (change)="selectAiFile($event)" style="max-width:100%;font-size:12px">
          <small *ngIf="aiFile" style="display:block;margin-top:6px;color:#475569">Selected: {{ aiFile.name }}</small>
          <label class="choice" style="margin-top:10px">
            <input type="checkbox" [checked]="aiSortActive" (change)="onMatchToggle($event)" [disabled]="aiLoading || !aiFile">
            <span>Show best matches for this CV</span>
          </label>
          <label class="choice" *ngIf="aiSortActive || aiFile">
            <input type="checkbox" [checked]="aiMode==='deep'" (change)="onDeepToggle($event)" [disabled]="aiLoading || !aiFile">
            <span>Use deeper AI analysis (slower)</span>
          </label>
          <small class="error" *ngIf="aiError" style="display:block;margin-top:8px">{{ aiError }}</small>
          <small *ngIf="aiLoading" style="display:block;margin-top:8px;color:#475569">{{ aiMode==='deep' ? 'Taking a closer look at each job match?' : 'Finding the best matches for this CV?' }}</small>
          <small *ngIf="aiSortActive && !aiLoading" style="display:block;margin-top:8px;color:#475569">Jobs are ordered by best match for this CV.</small>
        </div>

        <div class="filters-note" *ngIf="auth.hasRole('CANDIDATE') && !auth.hasRole('PLATFORM_ADMINISTRATOR')">
          <strong>For your CV</strong>
          <p>Show jobs that best match your profile.</p>
          <label class="choice" style="margin-top:10px">
            <input type="checkbox" [checked]="aiSortActive" (change)="onMatchToggle($event)" [disabled]="aiLoading">
            <span>Show best matches for my CV</span>
          </label>
          <label class="choice" *ngIf="aiSortActive">
            <input type="checkbox" [checked]="aiMode==='deep'" (change)="onDeepToggle($event)" [disabled]="aiLoading">
            <span>Use deeper AI analysis (slower)</span>
          </label>
          <small class="error" *ngIf="aiError" style="display:block;margin-top:8px">{{ aiError }}</small>
          <small *ngIf="aiLoading" style="display:block;margin-top:8px;color:#475569">{{ aiMode==='deep' ? 'Taking a closer look at each job match?' : 'Finding the best matches for your CV?' }}</small>
        </div>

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
            <article class="feed-post" *ngFor="let job of group.jobs; trackBy: trackJob" role="button" tabindex="0" (keydown.enter)="selectFromKeyboard(job, $event)" (keydown.space)="selectFromKeyboard(job, $event)"
               [class.selected]="job.id === selected?.id" [attr.aria-current]="job.id === selected?.id ? 'true' : null"
               (click)="select(job, $event)">
              <header class="feed-author">
                <img class="feed-avatar" *ngIf="job.authorAvatarUrl" [src]="job.authorAvatarUrl" alt="">
                <span class="logo md feed-avatar" *ngIf="!job.authorAvatarUrl" aria-hidden="true" [attr.data-tone]="hue(job.businessName || job.title)">{{ initials(job.authorName || job.businessName || job.title) }}</span>
                <span class="feed-byline"><strong>{{ job.authorName || job.businessName || 'Company' }}</strong><small>{{ job.authorHeadline || job.businessIndustry || 'Hiring team' }}</small></span>
                <small class="post-when">{{ ago(job.createdAt) }}</small>
              </header>
              <p class="feed-copy" [class.clamped]="!expandedPosts.has(job.id) && postText(job).length > 220">{{ postText(job) }}</p>
              <button class="feed-more" type="button" *ngIf="postText(job).length > 220" (click)="$event.stopPropagation(); togglePost(job.id)">{{ expandedPosts.has(job.id) ? 'see less' : '…see more' }}</button>
              <img class="feed-image" *ngIf="job.imageUrl" [src]="job.imageUrl" alt="Job post image">
              <div class="feed-role"><a class="post-title" [routerLink]="['/jobs', job.id]" (click)="$event.stopPropagation()">{{ job.title }}</a>
                <span class="post-company">{{ job.businessName || 'Company' }}<ng-container *ngIf="job.location"> · {{ job.location }}</ng-container><ng-container *ngIf="job.contractType"> · {{ job.contractType }}</ng-container></span>
                <span class="post-company" *ngIf="job.applicationCount != null">{{ job.applicationCount }} applicants</span>
                <span class="post-company" *ngIf="matchScore($any(job)) !== null"><strong style="color:#2563eb" title="Advisory CV/job text-match indicator; not a hiring probability">Match {{ matchScore($any(job)) }}/100</strong><span *ngIf="matchReason($any(job))" style="color:#475569"> ? {{ friendlyReason($any(job)) }}</span></span>
              </div>
              <footer class="feed-footer" (click)="$event.stopPropagation()">
                <button class="feed-action" type="button" [attr.aria-pressed]="saved.has(job.id)" (click)="toggleSaved(job.id)">{{ saved.has(job.id) ? 'Saved' : 'Save' }}</button>
                <a class="feed-apply" [routerLink]="['/jobs', job.id]">{{ auth.hasRole('PLATFORM_ADMINISTRATOR') ? 'View role' : 'View & apply' }}</a>
              </footer>
            </article>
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
            <sr-apply-box *ngIf="!auth.hasRole('PLATFORM_ADMINISTRATOR')" [job]="j" [applied]="applied.has(j.id)" (appliedChange)="markApplied(j)" />
            <button class="feed-action" type="button" [attr.aria-pressed]="saved.has(j.id)" (click)="toggleSaved(j.id)">{{ saved.has(j.id) ? 'Saved' : 'Save this job' }}</button>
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
  @ViewChild('queryInput') queryInput?: ElementRef<HTMLInputElement>;
  q = '';
  location = '';
  contractType = '';
  jobs: Job[] = [];
  groups: Group[] = [];
  selected: Job | null = null;
  applied = new Set<string>();
  saved = new Set<string>();
  expandedPosts = new Set<string>();
  aiFile: File | null = null;
  aiLoading = false;
  aiError = '';
  aiMatch: any = null;
  aiSortActive = false;
  aiMode: 'fast' | 'deep' = 'fast';
  loading = true;
  errorMessage = '';
  page = 0;
  totalElements = 0;
  totalPages = 0;
  private wantedId = '';
  private readonly pageSize = 15;

  candidateRecommendationsLoaded = false;
  candidateRecommendationsApplied = false;
  private recommendationScores = new Map<string, {score: number; reason: string}>();

  constructor(private readonly api: RecruitmentApiService, public readonly auth: AuthService,
              private readonly router: Router, private readonly route: ActivatedRoute,
              private readonly adminAi: AdminAiApiService, private readonly cvApi: CvApiService) {}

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

  selectAiFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file && !/\.(pdf|doc|docx)$/i.test(file.name)) { this.aiError = 'Choose a PDF, DOC, or DOCX file.'; input.value = ''; return; }
    this.aiFile = file; this.aiError = '';
  }
  clearAiFile() { this.aiFile = null; this.aiMatch = null; this.aiError = ''; this.aiSortActive = false; this.candidateRecommendationsApplied = false; this.load(); }
  setSortMode(mode: 'date' | 'fast' | 'deep') {
    if (this.aiLoading) return;
    this.aiError = '';
    if (mode === 'date') {
      this.aiSortActive = false;
      this.candidateRecommendationsApplied = false;
      this.jobs = this.jobs.map(j => ({...j, matchScore: undefined, matchReason: undefined} as any));
      this.groups = this.groupByDay(this.jobs);
      return;
    }
    this.aiMode = mode;
    this.aiSortActive = true;
    if (this.auth.hasRole('PLATFORM_ADMINISTRATOR')) {
      if (!this.aiFile) { this.aiError = 'Upload a CV first, then choose ML match or AI deep match.'; this.aiSortActive = false; return; }
      this.runAiMatch();
      return;
    }
    this.runCandidateAiSort();
  }
  runAiMatch() {
    if (this.aiLoading || !this.aiFile) return;
    this.aiLoading = true; this.aiError = ''; this.aiMatch = null;
    this.adminAi.matchUpload(this.aiFile, this.aiMode === 'deep').subscribe({
      next: result => {
        this.aiMatch = result;
        this.aiSortActive = true;
        const scores = new Map<string, number>((result.matches || []).map((m: any) => [m.jobId, Number(m.score) || 0]));
        const reasons = new Map<string, string>((result.matches || []).map((m: any) => [m.jobId, m.reason || '']));
        this.jobs = this.jobs.map(j => ({...j, matchScore: scores.get(j.id), matchReason: reasons.get(j.id)} as any))
          .sort((a: any, b: any) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
        this.groups = this.groupByDay(this.jobs);
        if (this.jobs.length) { this.selected = this.jobs[0]; this.wantedId = this.jobs[0].id; }
        this.aiLoading = false;
      },
      error: err => { this.aiError = apiError(err, 'Could not analyze this CV.'); this.aiLoading = false; }
    });
  }
  runCandidateAiSort() {
    if (!this.candidateRankingEnabled) { this.aiError = 'Sign in as a candidate and upload a CV to see your best matches.'; this.aiSortActive = false; return; }
    this.aiLoading = true; this.aiError = '';
    this.cvApi.recommendations(this.aiMode === 'deep').subscribe({
      next: values => {
        this.recommendationScores = new Map((values ?? []).map(value => [value.jobId, {score: Number(value.score) || 0, reason: value.reason || ''}]));
        this.candidateRecommendationsLoaded = true;
        this.aiLoading = false;
        this.applyCandidateRecommendations();
        if (!this.recommendationScores.size) { this.aiError = 'No matches found yet. Upload and analyze a CV first.'; this.aiSortActive = false; }
      },
      error: () => { this.aiLoading = false; this.aiError = 'Could not load your CV matches. Make sure your CV is uploaded and analyzed.'; this.aiSortActive = false; }
    });
  }

  onMatchToggle(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    if (!checked) { this.setSortMode('date'); return; }
    this.aiMode = this.aiMode === 'deep' ? 'deep' : 'fast';
    this.aiSortActive = true;
    if (this.auth.hasRole('PLATFORM_ADMINISTRATOR')) {
      if (!this.aiFile) { this.aiError = 'Upload a CV first.'; this.aiSortActive = false; return; }
      this.runAiMatch();
      return;
    }
    this.runCandidateAiSort();
  }

  onDeepToggle(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.aiMode = checked ? 'deep' : 'fast';
    if (!this.aiSortActive) {
      this.aiSortActive = true;
    }
    if (this.auth.hasRole('PLATFORM_ADMINISTRATOR')) {
      if (!this.aiFile) { this.aiError = 'Upload a CV first.'; this.aiSortActive = false; return; }
      this.runAiMatch();
      return;
    }
    this.candidateRecommendationsLoaded = false; // refetch for selected mode
    this.runCandidateAiSort();
  }
  matchScore(job: any): number | null { return typeof job?.matchScore === 'number' ? job.matchScore : null; }
  matchReason(job: any): string { return job?.matchReason || ''; }
  friendlyReason(job: any): string {
    const raw = this.matchReason(job);
    if (!raw) return '';
    let r = raw
      .replace(/Fast ML score\s*\d+%\s*[;:]?\s*/gi, '')
      .replace(/ML\/SLM score\s*\d+%\s*[;:]?\s*/gi, '')
      .replace(/SLM\/AI score\s*\d+%\s*[;:]?\s*/gi, '')
      .replace(/ML fast\s*:\s*/gi, '')
      .replace(/Fallback score[^:]*:\s*/gi, '')
      .replace(/Fallback score[^.]*\.?\s*/gi, '')
      .replace(/\? /g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // keep "matched:" / "missing:" but make friendly
    r = r.replace(/^matched\s*:/i, 'Matches your skills:');
    r = r.replace(/matched\s*:/i, 'Matches your skills:');
    r = r.replace(/missing\s*:/i, 'Skills to improve:');
    // dedupe repeated segments
    const parts = r.split(/\s*[?;]\s*/).map(x=>x.trim()).filter(Boolean);
    const seen = new Set<string>();
    const dedup: string[] = [];
    for (const part of parts) {
      const key = part.toLowerCase().replace(/[^a-z0-9, ]/g,'').trim();
      if (!key || seen.has(key)) continue;
      // skip if a longer segment already contains same info
      if ([...seen].some(k => k.includes(key) || key.includes(k))) continue;
      seen.add(key); dedup.push(part);
    }
    r = dedup.join(' ? ');
    if (!r) return '';
    return r.length > 140 ? r.slice(0, 137) + '...' : r;
  }

  private get candidateRankingEnabled() {
    return this.auth.authenticated() && this.auth.hasRole('CANDIDATE') && !this.auth.hasRole('PLATFORM_ADMINISTRATOR');
  }

  private applyCandidateRecommendations() {
    if (!this.aiSortActive || !this.candidateRankingEnabled || !this.candidateRecommendationsLoaded) return;
    this.candidateRecommendationsApplied = this.recommendationScores.size > 0;
    this.jobs = this.jobs.map(job => {
      const recommendation = this.recommendationScores.get(job.id);
      return {...job, matchScore: recommendation?.score, matchReason: recommendation?.reason};
    }).sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
    this.groups = this.groupByDay(this.jobs);
    this.selected = this.jobs.find(job => job.id === this.wantedId) ?? (this.wide ? this.groups[0]?.jobs[0] ?? null : null);
  }

  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    this.q = params.get('q') ?? '';
    this.location = params.get('location') ?? '';
    this.contractType = params.get('contract') ?? '';
    this.page = Number(params.get('page') ?? 0) || 0;
    this.wantedId = params.get('job') ?? '';
    // Candidates: default to best-match ordering (fast). Guests/admin: date order.
    if (this.auth.hasRole('CANDIDATE')) {
      this.api.candidateApplications().subscribe({next: items => this.applied = new Set(items.map(item => item.jobId)), error: () => undefined});
      if (this.candidateRankingEnabled) {
        this.aiMode = 'fast';
        this.aiSortActive = true;
        this.runCandidateAiSort();
      }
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
  postText(job: Job) { return job.postText || job.description || ''; }
  togglePost(id: string) { this.expandedPosts = new Set(this.expandedPosts); this.expandedPosts.has(id) ? this.expandedPosts.delete(id) : this.expandedPosts.add(id); }
  toggleSaved(id: string) {
    this.saved = new Set(this.saved);
    this.saved.has(id) ? this.saved.delete(id) : this.saved.add(id);
    try { localStorage.setItem('smartrecruit:saved-jobs', JSON.stringify([...this.saved])); } catch { /* Keep this page session usable when storage is unavailable. */ }
  }

  /** Wide screens: show the role in the preview pane. Narrow screens: follow the link to the role's page. */
  select(job: Job, event: MouseEvent) {
    if (!this.wide) { void this.router.navigate(['/jobs', job.id]); return; }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) return;
    event.preventDefault();
    this.selected = job;
    this.wantedId = job.id;
    this.syncUrl();
  }

  selectFromKeyboard(job: Job, event: Event) {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (!this.wide) { void this.router.navigate(['/jobs', job.id]); return; }
    this.selected = job;
    this.wantedId = job.id;
    this.syncUrl();
  }

  load() {
    try { this.saved = new Set(JSON.parse(localStorage.getItem('smartrecruit:saved-jobs') || '[]')); } catch { this.saved = new Set(); }
    this.loading = true;
    this.errorMessage = '';
    this.syncUrl();
    this.api.jobs(this.q.trim(), this.location.trim(), this.contractType, this.page, this.pageSize).subscribe({
      next: result => {
        this.jobs = result.content ?? [];
        this.totalElements = result.totalElements ?? this.jobs.length;
        this.totalPages = result.totalPages ?? 0;
        if (this.aiSortActive && this.candidateRecommendationsLoaded) {
          this.applyCandidateRecommendations();
        } else if (this.aiSortActive && this.aiMatch) {
          const scores = new Map<string, number>((this.aiMatch.matches || []).map((m: any) => [m.jobId, Number(m.score) || 0]));
          const reasons = new Map<string, string>((this.aiMatch.matches || []).map((m: any) => [m.jobId, m.reason || '']));
          this.jobs = this.jobs.map(j => ({...j, matchScore: scores.get(j.id), matchReason: reasons.get(j.id)} as any))
            .sort((a: any, b: any) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
        }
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
    const orderedJobs = [...jobs].sort((a, b) => this.candidateRecommendationsApplied
      ? (b.matchScore ?? -1) - (a.matchScore ?? -1)
      : b.createdAt.localeCompare(a.createdAt));
    for (const job of orderedJobs) {
      const name = label(job.createdAt);
      const group = groups.find(g => g.label === name);
      if (group) group.jobs.push(job); else groups.push({label: name, jobs: [job]});
    }
    return groups;
  }
}
