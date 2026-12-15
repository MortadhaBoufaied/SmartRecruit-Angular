import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {CandidateCv, CvAnalysis, JobRecommendation} from '../../models/api.models';
import {CvApiService} from '../../services/cv-api.service';
import {IconComponent} from '../../shared/icon.component';
import {dateOnly, saveBlob} from '../../shared/labels';
import {ConfirmService} from '../../shared/confirm.service';
import {TipComponent} from '../../shared/tip.component';

@Component({
  standalone: true,
  imports: [TipComponent, CommonModule, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <p class="label" style="margin:0 0 6px">Your CV workspace</p>
          <h1>{{ step === 1 ? 'CVs & match check' : 'CV check result' }}</h1>
          <p *ngIf="step === 1">Upload your CV, check how it reads for a specific role, then see which open jobs fit your skills.</p>
          <p *ngIf="step === 2">Review your score, what matches, what’s missing, and the jobs that fit your CV.</p>
        </div>
        <div class="row" style="gap:10px;align-items:center">
          <button class="btn" type="button" *ngIf="step === 2" (click)="step = 1"><sr-icon name="back" />Back to CV check</button>
          <a class="btn btn-primary" *ngIf="returnUrl && cvs.length" [routerLink]="returnUrl"><sr-icon name="back" />Back to the job</a>
        </div>
      </div>

      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" type="button" (click)="error = ''">Dismiss</button></div>

      <nav class="row" aria-label="CV check steps" style="gap:10px;align-items:center;flex-wrap:wrap">
        <button type="button" class="tag" [class.sea]="step === 1" [style.opacity]="step === 1 ? '1' : '.65'" (click)="step = 1">
          <strong style="margin-right:6px">1</strong> Upload &amp; check
        </button>
        <span class="muted" aria-hidden="true">→</span>
        <button type="button" class="tag" [class.sea]="step === 2" [style.opacity]="step === 2 ? '1' : '.65'" (click)="analysis && (step = 2)" [disabled]="!analysis">
          <strong style="margin-right:6px">2</strong> Result &amp; matching jobs
        </button>
      </nav>

      <ng-container *ngIf="step === 1">
        <div class="grid two" style="align-items:stretch">
          <section class="sheet" aria-labelledby="docs-title">
            <div class="sheet-head">
              <div>
                <p class="label" style="margin:0 0 4px">Step 1</p>
                <h2 id="docs-title">Your documents</h2>
                <p>Upload a CV (PDF, DOC or DOCX, up to 10 MB). It stays private.</p>
              </div>
              <span class="tag">{{ cvs.length }} {{ cvs.length === 1 ? 'file' : 'files' }}</span>
            </div>
            <div class="sheet-body stack">
              <label class="dropzone" [class.over]="dragging" (dragover)="$event.preventDefault(); dragging = true" (dragleave)="dragging = false" (drop)="drop($event)">
                <input type="file" accept=".pdf,.doc,.docx" (change)="pick($event)" [disabled]="uploading">
                <sr-icon name="upload" />
                <strong>{{ uploading ? 'Uploading…' : 'Drop a CV here or choose a file' }}</strong>
                <small>PDF, DOC or DOCX · max 10 MB</small>
              </label>

              <div class="skeleton block" *ngIf="loading"></div>
              <div class="list" *ngIf="!loading && cvs.length" style="border:1px solid var(--line);border-radius:var(--r-md)">
                <div class="item" *ngFor="let cv of cvs; trackBy: track" [class.selected]="cv.id === selectedCvId" (click)="selectedCvId = cv.id" style="cursor:pointer">
                  <span class="logo md" style="font-size:.72rem" aria-hidden="true" [attr.data-tone]="fileType(cv.originalFilename) === 'PDF' ? 0 : 3">{{ fileType(cv.originalFilename) }}</span>
                  <div class="item-main">
                    <h3 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ cv.originalFilename }}</h3>
                    <small>{{ size(cv.sizeBytes) }} · added {{ dateOnly(cv.uploadedAt) }}</small>
                  </div>
                  <div class="row" style="flex-wrap:nowrap">
                    <button class="btn btn-sm" type="button" [class.btn-primary]="cv.id === selectedCvId" (click)="$event.stopPropagation(); selectedCvId = cv.id; check()" [disabled]="busy === cv.id || busy === 'check'">Check</button>
                    <button class="btn btn-quiet btn-sm icon-btn" type="button" (click)="$event.stopPropagation(); download(cv)" [disabled]="busy === cv.id" title="Download"><sr-icon name="download" /><span class="sr-only">Download {{ cv.originalFilename }}</span></button>
                    <button class="btn btn-quiet btn-sm icon-btn" type="button" (click)="$event.stopPropagation(); remove(cv)" [disabled]="busy === cv.id" title="Delete"><sr-icon name="trash" /><span class="sr-only">Delete {{ cv.originalFilename }}</span></button>
                  </div>
                </div>
              </div>
              <p class="muted" *ngIf="!loading && !cvs.length">No CV yet. Upload one to start applying and get job matches.</p>
            </div>
          </section>

          <section class="sheet" aria-labelledby="check-title">
            <div class="sheet-head">
              <div>
                <p class="label" style="margin:0 0 4px">Step 2 (optional)</p>
                <h2 id="check-title">Check against a role</h2>
                <p>Pick a CV and (optionally) paste a job description to see what matches and what's missing.</p>
              </div>
            </div>
            <div class="sheet-body stack">
              <label class="field" *ngIf="cvs.length > 1"><span>CV to check</span>
                <select [(ngModel)]="selectedCvId"><option *ngFor="let cv of cvs" [value]="cv.id">{{ cv.originalFilename }}</option></select></label>
              <div class="field" *ngIf="cvs.length === 1 && cvs[0] as one">
                <span>CV to check</span>
                <div class="row" style="gap:8px;align-items:center"><span class="tag sea" style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ one.originalFilename }}</span></div>
              </div>
              <label class="field"><span>Target job description <span class="hint">optional</span></span>
                <textarea [(ngModel)]="jobDescription" rows="7" style="font-family:var(--serif)" placeholder="Paste the job post here for a role-specific check. Leave empty for a general CV check."></textarea>
                <small class="counter">{{ descriptionWords ? descriptionWords + ' word' + (descriptionWords === 1 ? '' : 's') : 'No job description — the check will be general.' }}</small></label>
              <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">
                <button class="btn btn-primary" type="button" (click)="check()" [disabled]="!cvs.length || busy === 'check'">
                  <sr-icon name="spark" />{{ busy === 'check' ? 'Checking…' : 'Run CV check' }}</button>
                <small class="muted" *ngIf="!cvs.length">Upload a CV first.</small>
                <button class="btn btn-quiet" type="button" *ngIf="analysis" (click)="step = 2">View last result →</button>
              </div>
            </div>
          </section>
        </div>
      </ng-container>

      <ng-container *ngIf="step === 2 && analysis as a">
        <section class="sheet" aria-labelledby="result-title">
          <div class="sheet-head">
            <div>
              <p class="label" style="margin:0 0 4px">Step 2</p>
              <h2 id="result-title">CV check result</h2>
              <p>How well <strong>{{ selectedCvName() }}</strong> reads<span *ngIf="jobDescription.trim()"> for the job description you pasted</span>.</p>
            </div>
            <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
              <span class="tag">{{ analysisProviderLabel(a) }}</span>
              <span class="tag sea" *ngIf="a.scoringMode">{{ scoringModeLabel(a.scoringMode) }}</span>
            </div>
          </div>
          <div class="sheet-body">
            <div class="grid two" style="align-items:start">
              <div class="stack" style="gap:18px">
                <div class="score-ring-row">
                  <svg class="score-ring" viewBox="0 0 120 120" role="img" [attr.aria-label]="'Score ' + (a.score | number:'1.0-0') + ' out of 100'"
                       [attr.data-level]="a.score >= 75 ? 'high' : a.score >= 50 ? 'mid' : 'low'">
                    <circle cx="60" cy="60" r="52" class="track" />
                    <circle cx="60" cy="60" r="52" class="value" *ngIf="a.score > 0" [attr.stroke-dasharray]="ring(a.score)" />
                    <text x="60" y="58" text-anchor="middle" class="num">{{ a.score | number:'1.0-0' }}</text>
                    <text x="60" y="80" text-anchor="middle" class="of">out of 100</text>
                  </svg>
                  <div class="stack tight">
                    <strong style="font-size:1.1rem">{{ verdict(a.score) }}</strong>
                    <p class="small" style="margin:0">This is a text-match indicator for this job description, not a prediction of hiring or screening outcomes. Check the matched and missing evidence below.</p>
                    <small class="muted" *ngIf="a.missingKeywords.length">{{ a.missingKeywords.length }} skill{{ a.missingKeywords.length === 1 ? '' : 's' }} from the job post not found</small>
                  </div>
                </div>
                <div class="stack tight" *ngIf="a.matchedKeywords.length"><span class="label">Matches the job description</span>
                  <div class="tags"><span class="tag ok" *ngFor="let s of a.matchedKeywords">{{ s }}</span></div></div>
                <div class="stack tight" *ngIf="a.missingKeywords.length"><span class="label">Asked for but missing</span>
                  <div class="tags"><span class="tag sun" *ngFor="let s of a.missingKeywords">{{ s }}</span></div></div>
              </div>

              <div class="stack" style="gap:18px">
                <div class="stack tight" *ngIf="a.skills.length"><span class="label">Skills found in your CV</span>
                  <div class="tags"><span class="tag sea" *ngFor="let s of a.skills">{{ s }}</span></div></div>
              </div>
            </div>

            <div class="stack" style="gap:18px;margin-top:18px;padding-top:18px;border-top:1px solid var(--line)" *ngIf="a.suggestions.length || a.coach?.summary">
              <div class="stack tight" *ngIf="a.suggestions.length"><span class="label">How to improve it</span>
                <ul class="prose" style="margin:0;padding-left:20px;font-size:.98rem"><li *ngFor="let s of a.suggestions">{{ s }}</li></ul></div>
              <aside class="stack tight" *ngIf="a.coach?.summary as coachSummary" aria-label="AI coach" style="padding:14px;border:1px solid var(--line);border-radius:var(--r-md);background:var(--surface)">
                <span class="label">AI coach · coaching, separate from your score</span>
                <p class="small" style="margin:0">{{ coachSummary }}</p>
                <ul class="prose" *ngIf="a.coach?.suggestedEdits?.length" style="margin:0;padding-left:20px;font-size:.95rem">
                  <li *ngFor="let edit of a.coach?.suggestedEdits">{{ edit }}</li>
                </ul>
              </aside>
            </div>
          </div>
        </section>

        <section class="sheet" aria-labelledby="matches-title">
          <div class="sheet-head">
            <div>
              <p class="label" style="margin:0 0 4px">Next step</p>
              <h2 id="matches-title">Jobs that match your CV</h2>
              <p>Open roles that best match the skills detected in your latest check.</p>
            </div>
            <span class="tag" *ngIf="recommendations.length">{{ recommendations.length }} {{ recommendations.length === 1 ? 'match' : 'matches' }}</span>
          </div>
          <div class="list" *ngIf="recommendations.length; else noMatches">
            <a class="item" *ngFor="let r of recommendations" [routerLink]="['/jobs', r.jobId]">
              <div class="item-main">
                <h3>{{ r.title }}</h3>
                <small>{{ r.location || 'Location not set' }} · {{ r.reason }}</small>
              </div>
              <div style="width:140px" class="fit">
                <div class="fit-bar"><b [style.width.%]="r.score"></b></div>
                <small style="text-align:right"><span class="score-pill" [class.high]="r.score >= 70" title="Advisory CV/job text-match indicator; not a hiring probability">{{ r.score | number:'1.0-0' }}/100</span> match score</small>
              </div>
            </a>
          </div>
          <ng-template #noMatches><div class="sheet-body"><p class="muted">{{ cvs.length ? 'Run a CV check to see matching jobs.' : 'Upload a CV and run a check to see matching jobs.' }}</p></div></ng-template>
        </section>
      </ng-container>
    </div>
  `
})
export class CvsComponent implements OnInit {
  readonly dateOnly = dateOnly;
  cvs: CandidateCv[] = [];
  analysis: CvAnalysis | null = null;
  recommendations: JobRecommendation[] = [];
  selectedCvId = '';
  checkedCvId = '';
  jobDescription = '';
  loading = true;
  uploading = false;
  dragging = false;
  busy = '';
  error = '';
  returnUrl = '';
  step: 1 | 2 = 1;

  constructor(private readonly confirmer: ConfirmService, private readonly api: CvApiService, private readonly toast: ApiStatusService, private readonly route: ActivatedRoute) {}

  ngOnInit() {
    const back = this.route.snapshot.queryParamMap.get('returnUrl');
    this.returnUrl = back?.startsWith('/') ? back : '';
    this.load();
    this.loadRecommendations();
  }

  track(_: number, cv: CandidateCv) { return cv.id; }
  fileType(name: string) { return name.split('.').pop()?.toUpperCase() || 'CV'; }
  size(bytes: number) { return bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`; }
  get descriptionWords() { return this.jobDescription.trim() ? this.jobDescription.trim().split(/\s+/).length : 0; }
  selectedCvName() { return this.cvs.find(c => c.id === (this.checkedCvId || this.selectedCvId))?.originalFilename || 'your CV'; }
  /** Dash pattern for the score ring (circumference of r=52). */
  ring(score: number) { const c = 2 * Math.PI * 52; return `${(Math.max(0, Math.min(100, score)) / 100) * c} ${c}`; }
  verdict(score: number) { return score >= 75 ? 'Strong match' : score >= 50 ? 'Good start' : 'Needs work'; }
  analysisProviderLabel(analysis: CvAnalysis) {
    if (analysis.fallbackUsed) return 'Heuristic fallback';
    if (analysis.provider === 'heuristic') return 'Heuristic';
    if (analysis.provider === 'cv-ml-service') return 'ML';
    return analysis.provider || 'Analysis provider unavailable';
  }
  scoringModeLabel(mode: string) {
    if (mode === 'semantic+skills') return 'Semantic + skills';
    if (mode === 'tfidf+skills') return 'TF-IDF + skills';
    return mode;
  }

  load() {
    this.loading = true;
    this.api.list().subscribe({
      next: values => { this.cvs = values.filter(cv => cv.status === 'ACTIVE'); this.selectedCvId ||= this.cvs[0]?.id ?? ''; this.loading = false; },
      error: error => { this.error = apiError(error, 'Your CVs could not be loaded.'); this.loading = false; }
    });
  }

  loadRecommendations() { this.api.recommendations().subscribe({next: values => this.recommendations = values, error: () => this.recommendations = []}); }

  pick(event: Event) { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (file) this.upload(file); input.value = ''; }
  drop(event: DragEvent) { event.preventDefault(); this.dragging = false; const file = event.dataTransfer?.files?.[0]; if (file) this.upload(file); }

  upload(file: File) {
    this.error = '';
    if (!/\.(pdf|doc|docx)$/i.test(file.name)) { this.error = 'Choose a PDF, DOC or DOCX file.'; return; }
    if (file.size > 10 * 1024 * 1024) { this.error = 'The file is larger than 10 MB. Export a lighter version of your CV.'; return; }
    this.uploading = true; this.error = '';
    this.api.upload(file).subscribe({
      next: cv => { this.uploading = false; this.selectedCvId = cv.id; this.toast.show(this.returnUrl ? 'CV uploaded. You can go back and apply.' : 'CV uploaded.'); this.load(); },
      error: error => {
        this.uploading = false;
        if (error?.status === 409) {
          this.toast.show('This CV is already in your list.');
          this.load();
          return;
        }
        this.error = apiError(error, 'The CV could not be uploaded.');
      }
    });
  }

  check() {
    const id = this.selectedCvId || this.cvs[0]?.id;
    if (!id) return;
    this.busy = 'check'; this.error = '';
    this.api.scan(id, this.jobDescription.trim()).subscribe({
      next: result => { this.analysis = {...result, score: result.score ?? 0, skills: result.skills ?? [], matchedKeywords: result.matchedKeywords ?? [],
        missingKeywords: result.missingKeywords ?? [], suggestions: result.suggestions ?? []}; this.checkedCvId = id; this.busy = ''; this.step = 2; this.loadRecommendations(); },
      error: error => { this.busy = ''; this.error = apiError(error, 'The CV check could not run.'); }
    });
  }

  download(cv: CandidateCv) {
    this.busy = cv.id;
    this.api.download(cv.id).subscribe({
      next: file => { saveBlob(file, cv.originalFilename); this.busy = ''; },
      error: error => { this.busy = ''; this.error = apiError(error, 'The CV could not be downloaded.'); }
    });
  }

  async remove(cv: CandidateCv) {
    if (!(await this.confirmer.ask({title: `Delete â€œ${cv.originalFilename}â€?`, message: 'Applications you already sent keep a reference to it.', confirm: 'Delete CV', danger: true}))) return;
    this.busy = cv.id;
    this.api.delete(cv.id).subscribe({
      next: () => {
        this.cvs = this.cvs.filter(item => item.id !== cv.id);
        if (this.analysis?.cvId === cv.id) this.analysis = null;
        if (this.selectedCvId === cv.id) this.selectedCvId = this.cvs[0]?.id ?? '';
        this.busy = ''; this.toast.show('CV deleted.');
      },
      error: error => { this.busy = ''; this.error = apiError(error, 'The CV could not be deleted.'); }
    });
  }
}







