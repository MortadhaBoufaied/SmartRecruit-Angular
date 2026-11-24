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
        <div><h1>CVs</h1><p>Keep your CVs here, check how well one reads against a role, and see jobs that match your skills. They are stored privately: nobody else can download them.</p></div>
        <a class="btn btn-primary" *ngIf="returnUrl && cvs.length" [routerLink]="returnUrl"><sr-icon name="back" />Back to the job</a>
      </div>

      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" type="button" (click)="error = ''">Dismiss</button></div>

      <sr-tip key="cvs" title="How the CV check works">
        <ol class="tip-steps"><li><strong>Upload</strong> a CV (PDF or Word).</li><li><strong>Check</strong> it. Paste a job description first if you want to compare with a specific role.</li>
          <li><strong>Read the result:</strong> a score out of 100, the skills found, what is missing, and matching jobs below.</li></ol>
      </sr-tip>

      <div class="grid two" style="align-items:start">
        <section class="sheet" aria-labelledby="docs-title">
          <div class="sheet-head"><div><h2 id="docs-title">Your documents</h2><p>PDF, DOC or DOCX, up to 10 MB.</p></div></div>
          <div class="sheet-body stack">
            <label class="dropzone" [class.over]="dragging" (dragover)="$event.preventDefault(); dragging = true" (dragleave)="dragging = false" (drop)="drop($event)">
              <input type="file" accept=".pdf,.doc,.docx" (change)="pick($event)" [disabled]="uploading">
              <sr-icon name="upload" />
              <strong>{{ uploading ? 'Uploading…' : 'Drop a CV here or choose a file' }}</strong>
              <small>Your file is stored privately.</small>
            </label>

            <div class="skeleton block" *ngIf="loading"></div>
            <div class="list" *ngIf="!loading && cvs.length" style="border:1px solid var(--line);border-radius:var(--r-md)">
              <div class="item" *ngFor="let cv of cvs; trackBy: track" [class.selected]="cv.id === checkedCvId">
                <span class="logo md" style="font-size:.72rem" aria-hidden="true" [attr.data-tone]="fileType(cv.originalFilename) === 'PDF' ? 0 : 3">{{ fileType(cv.originalFilename) }}</span>
                <div class="item-main"><h3 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ cv.originalFilename }}</h3>
                  <small>{{ size(cv.sizeBytes) }} · added {{ dateOnly(cv.uploadedAt) }}</small></div>
                <div class="row" style="flex-wrap:nowrap">
                  <button class="btn btn-sm" type="button" (click)="selectedCvId = cv.id; check()" [disabled]="busy === cv.id">Check</button>
                  <button class="btn btn-quiet btn-sm icon-btn" type="button" (click)="download(cv)" [disabled]="busy === cv.id" title="Download"><sr-icon name="download" /><span class="sr-only">Download {{ cv.originalFilename }}</span></button>
                  <button class="btn btn-quiet btn-sm icon-btn" type="button" (click)="remove(cv)" [disabled]="busy === cv.id" title="Delete"><sr-icon name="trash" /><span class="sr-only">Delete {{ cv.originalFilename }}</span></button>
                </div>
              </div>
            </div>
            <p class="muted" *ngIf="!loading && !cvs.length">No CV yet. Upload one to start applying.</p>
          </div>
        </section>

        <section class="sheet" aria-labelledby="check-title">
          <div class="sheet-head"><div><h2 id="check-title">CV check</h2><p>See which skills a recruiter's screening will pick up, and what is missing.</p></div></div>
          <div class="sheet-body stack">
            <label class="field" *ngIf="cvs.length > 1"><span>CV</span>
              <select [(ngModel)]="selectedCvId"><option *ngFor="let cv of cvs" [value]="cv.id">{{ cv.originalFilename }}</option></select></label>
            <label class="field"><span>Job description <span class="hint">optional</span></span>
              <textarea [(ngModel)]="jobDescription" rows="5" style="font-family:var(--serif)" placeholder="Paste the job post you are targeting to compare your CV with it."></textarea>
              <small class="counter">{{ descriptionWords ? descriptionWords + ' word' + (descriptionWords === 1 ? '' : 's') : 'Leave empty to check your CV on its own' }}</small></label>
            <button class="btn btn-primary" type="button" (click)="check()" [disabled]="!cvs.length || busy === 'check'" style="justify-self:start">
              <sr-icon name="spark" />{{ busy === 'check' ? 'Checking…' : 'Check my CV' }}</button>

            <div class="stack" *ngIf="analysis as a" aria-live="polite" style="gap:18px;padding-top:6px;border-top:1px solid var(--line)">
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
                  <p class="small">{{ a.score >= 75 ? 'Recruiter screening will pick up most of what they look for.' : a.score >= 50 ? 'A few changes below would make your CV stand out.' : 'Start with the missing skills and the tips below.' }}</p>
                  <small *ngIf="a.missingKeywords.length">{{ a.missingKeywords.length }} skill{{ a.missingKeywords.length === 1 ? '' : 's' }} from the job post not found</small>
                </div>
              </div>
              <div class="stack tight" *ngIf="a.skills.length"><span class="label">Skills found in your CV</span><div class="tags"><span class="tag sea" *ngFor="let s of a.skills">{{ s }}</span></div></div>
              <div class="stack tight" *ngIf="a.matchedKeywords.length"><span class="label">Matches the job description</span>
                <div class="tags"><span class="tag ok" *ngFor="let s of a.matchedKeywords">{{ s }}</span></div></div>
              <div class="stack tight" *ngIf="a.missingKeywords.length"><span class="label">Asked for but missing</span>
                <div class="tags"><span class="tag sun" *ngFor="let s of a.missingKeywords">{{ s }}</span></div></div>
              <div class="stack tight" *ngIf="a.suggestions.length"><span class="label">How to improve it</span>
                <ul class="prose" style="margin:0;padding-left:20px;font-size:.98rem"><li *ngFor="let s of a.suggestions">{{ s }}</li></ul></div>
            </div>
          </div>
        </section>
      </div>

      <section class="sheet" aria-labelledby="matches-title">
        <div class="sheet-head"><div><h2 id="matches-title">Jobs that match your CV</h2><p>Based on the skills in your latest CV check.</p></div></div>
        <div class="list" *ngIf="recommendations.length; else noMatches">
          <a class="item" *ngFor="let r of recommendations" [routerLink]="['/jobs', r.jobId]">
            <div class="item-main"><h3>{{ r.title }}</h3><small>{{ r.location || 'Location not set' }} · {{ r.reason }}</small></div>
            <div style="width:120px" class="fit"><div class="fit-bar"><b [style.width.%]="r.score"></b></div><small style="text-align:right"><span class="score-pill" [class.high]="r.score >= 70">{{ r.score | number:'1.0-0' }}%</span> match</small></div>
          </a>
        </div>
        <ng-template #noMatches><div class="sheet-body"><p class="muted">{{ cvs.length ? 'Run a CV check to see matching jobs.' : 'Upload a CV and run a check to see matching jobs.' }}</p></div></ng-template>
      </section>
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
  /** Dash pattern for the score ring (circumference of r=52). */
  ring(score: number) { const c = 2 * Math.PI * 52; return `${(Math.max(0, Math.min(100, score)) / 100) * c} ${c}`; }
  verdict(score: number) { return score >= 75 ? 'Strong match' : score >= 50 ? 'Good start' : 'Needs work'; }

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
    this.uploading = true;
    this.api.upload(file).subscribe({
      next: cv => { this.uploading = false; this.selectedCvId = cv.id; this.toast.show(this.returnUrl ? 'CV uploaded. You can go back and apply.' : 'CV uploaded.'); this.load(); },
      error: error => { this.uploading = false; this.error = apiError(error, 'The CV could not be uploaded.'); }
    });
  }

  check() {
    const id = this.selectedCvId || this.cvs[0]?.id;
    if (!id) return;
    this.busy = 'check'; this.error = '';
    this.api.scan(id, this.jobDescription.trim()).subscribe({
      next: result => { this.analysis = {...result, score: result.score ?? 0, skills: result.skills ?? [], matchedKeywords: result.matchedKeywords ?? [],
        missingKeywords: result.missingKeywords ?? [], suggestions: result.suggestions ?? []}; this.checkedCvId = id; this.busy = ''; this.loadRecommendations(); },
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
    if (!(await this.confirmer.ask({title: `Delete “${cv.originalFilename}”?`, message: 'Applications you already sent keep a reference to it.', confirm: 'Delete CV', danger: true}))) return;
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
