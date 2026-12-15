import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {FormBuilder, FormsModule, ReactiveFormsModule, Validators} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {catchError, forkJoin, from, mergeMap, of} from 'rxjs';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {Application, ApplicationAiScore, ApplicationStatus, Business, Interview, Job, JobRequest} from '../../models/api.models';
import {InterviewApiService} from '../../services/interview-api.service';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {CountComponent} from '../../shared/count.component';
import {IconComponent} from '../../shared/icon.component';
import {CONTRACT_TYPES, ago, dateOnly, dateTime, hue, initials, saveBlob} from '../../shared/labels';
import {StatusComponent} from '../../shared/status.component';
import {ConfirmService} from '../../shared/confirm.service';
import {TipComponent} from '../../shared/tip.component';

type Tab = 'jobs' | 'pipeline' | 'company';
const LANES: {status: ApplicationStatus; label: string}[] = [
  {status: 'PENDING', label: 'Applied'},
  {status: 'REVIEWING', label: 'In review'},
  {status: 'INTERVIEW', label: 'Interview'},
  {status: 'HIRED', label: 'Hired'},
  {status: 'REJECTED', label: 'Not selected'}
];

@Component({
  standalone: true,
  imports: [TipComponent, CommonModule, FormsModule, ReactiveFormsModule, RouterLink, IconComponent, CountComponent, StatusComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>Jobs & candidates</h1><p>Post roles, review applicants and move them through your hiring stages.</p></div>
        <div class="page-actions"><button class="btn btn-primary" type="button" (click)="newJob()"><sr-icon name="plus" />Post a job</button></div>
      </div>

      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" type="button" (click)="error = ''">Dismiss</button></div>

      <div class="alert notice" *ngIf="!loading && !businesses.length && tab !== 'company'">
        <p><strong>Add your company first.</strong> Candidates see its name, city and description on every job you post.</p>
        <button class="btn btn-sm btn-primary" type="button" (click)="setTab('company')">Add company</button>
      </div>

      <div class="tabs" role="tablist" aria-label="Workspace sections">
        <button role="tab" [attr.aria-selected]="tab === 'jobs'" (click)="setTab('jobs')">Jobs<span class="count">{{ jobs.length }}</span></button>
        <button role="tab" [attr.aria-selected]="tab === 'pipeline'" (click)="setTab('pipeline')">Pipeline<span class="count">{{ applications.length }}</span></button>
        <button role="tab" [attr.aria-selected]="tab === 'company'" (click)="setTab('company')">Company</button>
      </div>

      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack"><div class="skeleton block" *ngFor="let s of [1,2,3]"></div></div></div>

      <!-- ======================================== jobs -->
      <sr-tip *ngIf="!loading && tab === 'jobs' && jobs.length" key="recruiter-jobs" title="Managing your roles">
        <strong>Close</strong> a role to stop new applications; applicants stay in your pipeline and you can reopen it anytime.
        <strong>Delete</strong> removes it from the job board for good. The number of applicants opens that role's pipeline.
      </sr-tip>
      <section class="sheet" *ngIf="!loading && tab === 'jobs'" aria-label="Your jobs">
        <div class="table-wrap" *ngIf="jobs.length; else noJobs">
          <table>
            <thead><tr><th>Role</th><th>Status</th><th class="num">Applicants</th><th>Posted</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr *ngFor="let job of visibleJobs; trackBy: trackById">
                <td><div class="cell-title">{{ job.title }}</div><small>{{ job.location }}{{ job.location && job.contractType ? ' · ' : '' }}{{ job.contractType }}</small></td>
                <td><sr-status [value]="job.status" /></td>
                <td class="num"><button class="link-btn" type="button" (click)="openPipeline(job.id)">{{ job.applicationCount ?? 0 }}</button></td>
                <td><small>{{ dateOnly(job.createdAt) }}</small></td>
                <td>
                  <div class="row end" style="flex-wrap:nowrap">
                    <a class="btn btn-quiet btn-sm" *ngIf="job.status === 'OPEN'" [routerLink]="['/jobs', job.id]" title="View public page"><sr-icon name="external" /><span class="sr-only">View public page</span></a>
                    <button class="btn btn-sm" type="button" (click)="editJob(job)" [disabled]="busy === job.id">Edit</button>
                    <button class="btn btn-sm" type="button" *ngIf="job.status === 'OPEN'" (click)="setJobState(job, 'close')" [disabled]="busy === job.id">Close</button>
                    <button class="btn btn-sm" type="button" *ngIf="job.status === 'CLOSED'" (click)="setJobState(job, 'reopen')" [disabled]="busy === job.id">Reopen</button>
                    <button class="btn btn-sm btn-danger" type="button" (click)="removeJob(job)" [disabled]="busy === job.id" title="Delete role"><sr-icon name="trash" /><span class="sr-only">Delete</span></button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #noJobs>
          <div class="empty"><span class="empty-mark"><sr-icon name="briefcase" /></span><h3>No roles yet</h3>
            <p>Post a role and it appears on the public job board right away.</p>
            <button class="btn btn-primary" type="button" (click)="newJob()">Post a job</button></div>
        </ng-template>
      </section>

      <!-- ======================================== pipeline -->
      <ng-container *ngIf="!loading && tab === 'pipeline'">
        <sr-tip key="pipeline" title="How the pipeline works">
          Each column is a hiring stage. <strong>Drag a candidate</strong> to another column to change their stage, or <strong>open their card</strong> to read their message, view their CV and book an interview.
          Candidates get a notification every time you change their stage.
        </sr-tip>
        <div class="row between">
          <label class="field" style="min-width:260px;max-width:360px"><span class="sr-only">Role</span>
            <select [(ngModel)]="jobFilter" (ngModelChange)="syncUrl()">
              <option value="">All roles ({{ applications.length }} applicants)</option>
              <option *ngFor="let job of jobs" [value]="job.id">{{ job.title }} ({{ job.applicationCount ?? 0 }})</option>
            </select>
          </label>
          <small class="drag-hint">Sort by AI score · <span class="no-touch">Drag a card to another column, or open it to change the stage.</span><span class="touch">Open a card to change the stage.</span></small>
        </div>

        <div class="pipeline" *ngIf="applications.length; else noApplicants">
          <section class="lane" *ngFor="let lane of lanes" [attr.data-stage]="lane.status" [attr.aria-label]="lane.label"
                   [class.drop-target]="dropTarget === lane.status" (dragover)="dragOver(lane.status, $event)"
                   (dragleave)="dragLeave(lane.status, $event)" (drop)="drop(lane.status, $event)">
            <div class="lane-head">{{ lane.label }}<span>{{ inLane(lane.status).length }}</span></div>
            <button type="button" class="card" *ngFor="let app of inLane(lane.status); trackBy: trackById"
                    [class.selected]="app.id === selected?.id" [class.dragging]="dragging?.id === app.id" [class.moving]="busy === app.id"
                    draggable="true" (dragstart)="dragStart(app, $event)" (dragend)="dragEnd()" (click)="openApplication(app)"
                    [attr.aria-label]="(app.candidateName || 'Candidate') + ', ' + (app.jobTitle || '') + ', ' + lane.label + '. Open to change the stage.'">
              <span class="card-top">
                <span class="avatar sm" aria-hidden="true" [attr.data-tone]="hue(app.candidateName)">{{ initials(app.candidateName) }}</span>
                <h4>{{ app.candidateName || 'Candidate' }}</h4>
                <span class="tag plum" *ngIf="aiScores.get(app.id) as ai" [title]="ai.scoringMode || 'AI CV score'">AI {{ ai.score }}%</span>
                <span class="card-grip" aria-hidden="true"></span>
              </span>
              <span class="card-job">{{ app.jobTitle }}</span>
              <span class="card-tags">
                <span class="tag" *ngIf="app.message" title="Wrote a message"><sr-icon name="chat" />Message</span>
                <span class="tag plum" *ngIf="interviewFor(app) as i"><sr-icon name="calendar" />{{ i.scheduledAt | date:'d MMM, HH:mm' }}</span>
              </span>
              <small class="card-when">{{ lane.status === 'PENDING' ? 'Applied ' + ago(app.createdAt) : 'Moved here ' + ago(app.updatedAt || app.createdAt) }}</small>
            </button>
            <small class="lane-empty" *ngIf="!inLane(lane.status).length">{{ dragging ? 'Drop here' : 'No one here' }}</small>
          </section>
        </div>
        <ng-template #noApplicants>
          <div class="sheet empty"><span class="empty-mark"><sr-icon name="users" /></span><h3>No applicants yet</h3>
            <p>Applications for your open roles appear here. Share your job links to reach more candidates.</p></div>
        </ng-template>
      </ng-container>

      <!-- ======================================== company -->
      <ng-container *ngIf="!loading && tab === 'company'">
        <section class="sheet" *ngFor="let b of businesses">
          <div class="sheet-head">
            <div class="row"><span class="logo" aria-hidden="true" [attr.data-tone]="hue(b.name)">{{ initials(b.name) }}</span>
              <div><h2>{{ b.name }}</h2><small>{{ b.industry }}{{ b.industry && b.city ? ' · ' : '' }}{{ b.city }}{{ b.city && b.country ? ', ' : '' }}{{ b.country }}</small></div></div>
            <div class="row"><sr-status [value]="b.status" /><button class="btn btn-sm" type="button" (click)="editBusiness(b)">Edit</button></div>
          </div>
          <div class="sheet-body"><p>{{ b.description || 'No description yet. A short description helps candidates decide to apply.' }}</p>
            <p class="small" *ngIf="b.status === 'INACTIVE'" style="margin-top:8px">An administrator deactivated this company. Its roles are closed and new roles cannot be posted.</p></div>
        </section>
        <section class="sheet" *ngIf="!businesses.length || businessEditing === 'new'">
          <div class="sheet-head"><div><h2>{{ businesses.length ? 'Add another company' : 'Add your company' }}</h2><p>This is what candidates see next to your roles.</p></div></div>
          <ng-container *ngTemplateOutlet="businessFormTpl"></ng-container>
        </section>
        <button class="btn" type="button" *ngIf="businesses.length && businessEditing !== 'new'" (click)="newBusiness()" style="justify-self:start"><sr-icon name="plus" />Add another company</button>
      </ng-container>
    </div>

    <!-- ======================================== job editor -->
    <div class="dialog-backdrop" *ngIf="jobEditorOpen" (click)="closeJobEditor()">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="job-editor-title" (click)="$event.stopPropagation()" (keydown.escape)="closeJobEditor()">
        <div class="sheet-head"><h2 id="job-editor-title">{{ editingJobId ? 'Edit role' : 'Post a job' }}</h2>
          <button class="btn btn-quiet icon-btn" type="button" aria-label="Close" (click)="closeJobEditor()"><sr-icon name="x" /></button></div>
        <form class="sheet-body form" [formGroup]="jobForm" (ngSubmit)="saveJob()" novalidate>
          <label class="field" *ngIf="businesses.length > 1 && !editingJobId"><span>Company</span>
            <select formControlName="businessId"><option *ngFor="let b of activeBusinesses" [value]="b.id">{{ b.name }}</option></select></label>
          <label class="field"><span>Job title</span><input formControlName="title" placeholder="e.g. Senior Java developer" maxlength="250">
            <small class="err" *ngIf="jobForm.controls.title.touched && jobForm.controls.title.invalid">Enter a job title.</small></label>
          <div class="form-grid">
            <label class="field"><span>Location</span><input formControlName="location" placeholder="Tunis, hybrid, remote…" maxlength="250"></label>
            <label class="field"><span>Contract</span><select formControlName="contractType"><option *ngFor="let t of contractTypes" [value]="t">{{ t }}</option></select></label>
          </div>
          <label class="field"><span>Description</span>
            <textarea formControlName="description" rows="10" placeholder="What the person will do, the skills you need, and what you offer."></textarea>
            <small class="hint">Candidates read this first, and the CV matcher uses it to suggest your role to the right people.
              <span class="counter">{{ jobWords }} word{{ jobWords === 1 ? '' : 's' }}{{ jobWords && jobWords < 60 ? ', aim for at least 60 so the matcher has enough to work with' : '' }}</span></small>
            <small class="err" *ngIf="jobForm.controls.description.touched && jobForm.controls.description.invalid">Add a description.</small></label>
          <label class="field"><span>Feed post text <span class="hint">optional</span></span><textarea formControlName="postText" rows="5" maxlength="3000" placeholder="Introduce the opportunity in your own words."></textarea><small class="hint">{{ jobForm.controls.postText.value.length }}/3000 characters</small></label>
          <label class="field"><span>Post image <span class="hint">optional ? JPEG, PNG or WebP ? up to 2 MB</span></span><input type="file" accept="image/jpeg,image/png,image/webp" (change)="choosePostImage($event)"></label>
          <div class="post-image-preview" *ngIf="postImagePreview || (editingImageUrl && !removeExistingImage)"><img [src]="postImagePreview || editingImageUrl" alt="Selected job post image"><button class="btn btn-sm" type="button" (click)="removePostImage()">Remove image</button></div>
          <div class="row end">
            <button class="btn" type="button" (click)="closeJobEditor()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy === 'job'">{{ busy === 'job' ? 'Saving…' : editingJobId ? 'Save changes' : 'Publish job' }}</button>
          </div>
        </form>
      </div>
    </div>

    <!-- ======================================== application panel -->
    <div class="dialog-backdrop" *ngIf="selected as app" (click)="closeApplication()">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="app-title" (click)="$event.stopPropagation()" (keydown.escape)="closeApplication()">
        <div class="sheet-head">
          <div class="row"><span class="avatar lg" aria-hidden="true" [attr.data-tone]="hue(app.candidateName)">{{ initials(app.candidateName) }}</span>
            <div><h2 id="app-title">{{ app.candidateName || 'Candidate' }}</h2><small>Applied for {{ app.jobTitle }} · {{ ago(app.createdAt) }}</small></div></div>
          <button class="btn btn-quiet icon-btn" type="button" aria-label="Close" (click)="closeApplication()"><sr-icon name="x" /></button>
        </div>
        <div class="sheet-body stack" style="gap:18px">
          <div class="row between">
            <div class="row"><sr-status [value]="app.status" />
              <a *ngIf="app.candidateEmail" class="row small" [href]="'mailto:' + app.candidateEmail"><sr-icon name="mail" />{{ app.candidateEmail }}</a></div>
            <button class="btn btn-sm btn-primary" type="button" (click)="openCv(app)" [disabled]="busy === 'cv'"><sr-icon name="file" />{{ busy === 'cv' ? 'Opening…' : 'View CV' }}</button>
          </div>
          <div class="well" *ngIf="aiScores.get(app.id) as ai">
            <strong>AI CV score: {{ ai.score }}%</strong>
            <small *ngIf="ai.coach?.summary"> · {{ ai.coach?.summary }}</small>
            <small *ngIf="ai.scoringMode"> · {{ ai.scoringMode }}</small>
          </div>

          <div class="stack tight">
            <span class="label">Message from the candidate</span>
            <blockquote class="quote" *ngIf="app.message; else noMessage">{{ app.message }}</blockquote>
            <ng-template #noMessage><p class="muted">The candidate did not add a message.</p></ng-template>
          </div>

          <div class="stack tight" *ngIf="app.status !== 'UNAVAILABLE'">
            <span class="label">Move to stage</span>
            <div class="segmented" role="group" aria-label="Application stage" style="flex-wrap:wrap">
              <button type="button" *ngFor="let lane of lanes" [attr.aria-pressed]="app.status === lane.status"
                      [disabled]="busy === app.id" (click)="move(app, lane.status)">{{ lane.label }}</button>
            </div>
          </div>

          <div class="well stack" *ngIf="interviewFor(app) as i; else bookTpl">
            <strong>Interview {{ i.status === 'SCHEDULED' ? 'booked' : (i.status === 'DONE' ? 'completed' : 'cancelled') }}</strong>
            <span class="small">{{ dateTime(i.scheduledAt) }} · {{ i.durationMinutes }} min · SmartRecruit video room</span>
            <div class="row">
              <a class="btn btn-sm btn-primary" *ngIf="i.status === 'SCHEDULED'" [routerLink]="['/interviews', i.id, 'room']"><sr-icon name="video" />Open the room</a>
              <a class="btn btn-sm" routerLink="/interviews">Manage in Interviews</a>
            </div>
          </div>
          <ng-template #bookTpl>
            <form class="well form" *ngIf="app.status !== 'REJECTED' && app.status !== 'UNAVAILABLE' && app.status !== 'HIRED'" (ngSubmit)="book(app)" #bookForm="ngForm">
              <strong>Book an interview</strong>
              <div class="form-grid">
                <label class="field"><span>Date and time</span><input type="datetime-local" name="when" [(ngModel)]="booking.when" required [min]="minDate"></label>
                <label class="field"><span>Duration</span><select name="duration" [(ngModel)]="booking.duration">
                  <option [ngValue]="30">30 minutes</option><option [ngValue]="45">45 minutes</option><option [ngValue]="60">1 hour</option><option [ngValue]="90">1 hour 30</option></select></label>
                <div class="field full">
                  <span class="label">Where</span>
                  <div class="where">
                    <span class="logo md" data-tone="0" aria-hidden="true"><sr-icon name="video" /></span>
                    <span><strong>SmartRecruit video room</strong><small>Nothing to install. You and the candidate join from Interviews, with chat and screen sharing.</small></span>
                  </div>
                  <button class="link-btn" type="button" *ngIf="!outsideLink" (click)="outsideLink = true" style="justify-self:start">Use a Zoom, Meet, Teams or Webex link instead</button>
                  <label class="field" *ngIf="outsideLink"><span class="sr-only">Outside meeting link</span>
                    <input type="url" name="link" [(ngModel)]="booking.link" placeholder="https://meet.google.com/…">
                    <small class="hint">Optional. The SmartRecruit room stays available too.</small></label>
                </div>
                <label class="field full"><span>Notes for the candidate <span class="hint">optional</span></span><textarea name="notes" [(ngModel)]="booking.notes" rows="3" placeholder="Who they will meet, what to prepare."></textarea></label>
              </div>
              <div class="row end"><button class="btn btn-primary" type="submit" [disabled]="busy === 'book' || !bookForm.valid">{{ busy === 'book' ? 'Booking…' : 'Book interview' }}</button></div>
            </form>
          </ng-template>
        </div>
      </div>
    </div>

    <!-- ======================================== business form -->
    <ng-template #businessFormTpl>
      <form class="sheet-body form" [formGroup]="businessForm" (ngSubmit)="saveBusiness()" novalidate>
        <div class="form-grid">
          <label class="field full"><span>Company name</span><input formControlName="name" maxlength="200">
            <small class="err" *ngIf="businessForm.controls.name.touched && businessForm.controls.name.invalid">Enter the company name.</small></label>
          <label class="field"><span>Industry</span><input formControlName="industry" placeholder="e.g. Financial technology" maxlength="120"></label>
          <label class="field"><span>Website</span><input formControlName="website" placeholder="https://" maxlength="500"></label>
          <label class="field"><span>City</span><input formControlName="city" placeholder="Tunis" maxlength="120"></label>
          <label class="field"><span>Country</span><input formControlName="country" placeholder="Tunisia" maxlength="120"></label>
          <label class="field full"><span>Address <span class="hint">optional</span></span><input formControlName="address" maxlength="500"></label>
          <label class="field full"><span>About the company</span><textarea formControlName="description" rows="4" maxlength="2000" placeholder="What you do and what it's like to work with you."></textarea>
            <sr-count [value]="businessForm.controls.description.value" [max]="2000" /></label>
        </div>
        <div class="row end">
          <button class="btn" type="button" *ngIf="businessEditing" (click)="businessEditing = ''">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy === 'business'">{{ busy === 'business' ? 'Saving…' : (businessEditing && businessEditing !== 'new' ? 'Save company' : 'Add company') }}</button>
        </div>
      </form>
    </ng-template>

    <div class="dialog-backdrop" *ngIf="businessEditing && businessEditing !== 'new'" (click)="businessEditing = ''">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="biz-title" (click)="$event.stopPropagation()">
        <div class="sheet-head"><h2 id="biz-title">Edit company</h2><button class="btn btn-quiet icon-btn" type="button" aria-label="Close" (click)="businessEditing = ''"><sr-icon name="x" /></button></div>
        <ng-container *ngTemplateOutlet="businessFormTpl"></ng-container>
      </div>
    </div>
  `
})
export class RecruiterComponent implements OnInit {
  readonly aiScores = new Map<string, ApplicationAiScore>();
  private readonly requestedAiScores = new Set<string>();
  readonly lanes = LANES;
  readonly contractTypes = CONTRACT_TYPES;
  readonly ago = ago; readonly dateTime = dateTime; readonly dateOnly = dateOnly; readonly initials = initials;
  readonly hue = hue;
  tab: Tab = 'jobs';
  businesses: Business[] = [];
  jobs: Job[] = [];
  applications: Application[] = [];
  interviews: Interview[] = [];
  jobFilter = '';
  selected: Application | null = null;
  loading = true;
  busy = '';
  error = '';
  jobEditorOpen = false;
  editingJobId = '';
  businessEditing = '';
  booking = {when: '', duration: 45, link: '', notes: ''};
  outsideLink = false;

  readonly jobForm = this.fb.nonNullable.group({
    businessId: ['', Validators.required],
    title: ['', [Validators.required, Validators.maxLength(250)]],
    description: ['', [Validators.required, Validators.maxLength(10000)]],
    location: ['', Validators.maxLength(250)],
    contractType: ['Full-time'],
    postText: ['', Validators.maxLength(3000)]
  });
  postImageFile: File | null = null;
  postImagePreview = '';
  editingImageUrl = '';
  removeExistingImage = false;
  readonly businessForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: [''], website: [''], industry: [''], address: [''], city: [''], country: ['Tunisia']
  });

  constructor(private readonly confirmer: ConfirmService, private readonly fb: FormBuilder, private readonly api: RecruitmentApiService, private readonly interviewApi: InterviewApiService,
              private readonly toast: ApiStatusService, private readonly route: ActivatedRoute, private readonly router: Router) {}

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    if (q.get('view') === 'pipeline' || q.get('job') || q.get('app')) this.tab = 'pipeline';
    if (q.get('view') === 'company') this.tab = 'company';
    this.jobFilter = q.get('job') ?? '';
    this.load(() => {
      const appId = q.get('app');
      if (appId) { const app = this.applications.find(a => a.id === appId); if (app) this.openApplication(app); }
      if (q.get('new')) this.newJob();
    });
  }

  get activeBusinesses() { return this.businesses.filter(b => b.status === 'ACTIVE'); }
  get visibleJobs() { return [...this.jobs].sort((a, b) => (a.status === 'OPEN' ? 0 : 1) - (b.status === 'OPEN' ? 0 : 1) || b.createdAt.localeCompare(a.createdAt)); }
  get minDate() { const d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0); return d.toISOString().slice(0, 16); }
  trackById(_: number, x: {id: string}) { return x.id; }
  inLane(status: ApplicationStatus) {
    return this.applications.map((app, index) => ({app, index}))
      .filter(({app}) => app.status === status && (!this.jobFilter || app.jobId === this.jobFilter))
      .sort((a, b) => (this.aiScores.get(b.app.id)?.score ?? -1) - (this.aiScores.get(a.app.id)?.score ?? -1) || a.index - b.index)
      .map(({app}) => app);
  }

  private loadAiScores(applications: Application[]) {
    const pending = applications.filter(app => app.candidateCvId && app.status !== 'UNAVAILABLE' && !this.requestedAiScores.has(app.id));
    pending.forEach(app => this.requestedAiScores.add(app.id));
    from(pending).pipe(mergeMap(app => this.api.applicationAiScore(app.id, app.jobId).pipe(
      catchError(() => of(null)),
      mergeMap(score => of({id: app.id, score}))
    ), 3)).subscribe(({id, score}) => { if (score) this.aiScores.set(id, score); });
  }
  interviewFor(app: Application) { return this.interviews.filter(i => i.applicationId === app.id).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0]; }

  setTab(tab: Tab) { this.tab = tab; this.syncUrl(); }
  openPipeline(jobId: string) { this.jobFilter = jobId; this.setTab('pipeline'); }
  syncUrl() {
    void this.router.navigate([], {relativeTo: this.route, replaceUrl: true,
      queryParams: {view: this.tab === 'jobs' ? null : this.tab, job: this.tab === 'pipeline' && this.jobFilter ? this.jobFilter : null, app: this.selected?.id ?? null}});
  }

  load(after?: () => void) {
    this.loading = true;
    forkJoin({
      businesses: this.api.recruiterBusinesses(),
      jobs: this.api.recruiterJobs(),
      applications: this.api.recruiterApplications(),
      interviews: this.interviewApi.recruiter().pipe(catchError(() => of([] as Interview[])))
    }).subscribe({
      next: r => {
        this.businesses = r.businesses; this.jobs = r.jobs; this.applications = r.applications; this.interviews = r.interviews;
        this.loadAiScores(this.applications);
        this.loading = false;
        after?.();
      },
      error: error => { this.error = apiError(error, 'Your workspace could not be loaded.'); this.loading = false; }
    });
  }

  // ---------------------------------------------------------------- jobs
  newJob() {
    if (!this.activeBusinesses.length) { this.setTab('company'); this.toast.show('Add your company before posting a job.', 'error'); return; }
    this.editingJobId = '';
    this.jobForm.reset({businessId: this.activeBusinesses[0].id, title: '', description: '', location: this.activeBusinesses[0].city ?? '', contractType: 'Full-time', postText: ''});
    this.resetPostImage(); this.editingImageUrl = ''; this.removeExistingImage = false;
    this.jobEditorOpen = true;
  }
  editJob(job: Job) {
    this.editingJobId = job.id;
    this.jobForm.reset({businessId: job.businessId, title: job.title, description: job.description, location: job.location ?? '', contractType: job.contractType || 'Full-time', postText: job.postText || ''});
    this.resetPostImage(); this.editingImageUrl = job.imageUrl || '';
    this.jobEditorOpen = true;
  }
  closeJobEditor() { this.jobEditorOpen = false; this.editingJobId = ''; this.resetPostImage(); this.editingImageUrl = ''; this.removeExistingImage = false; }
  choosePostImage(event: Event) { const file = (event.target as HTMLInputElement).files?.[0] || null; if (!file) return; if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) { this.error = 'Choose a JPEG, PNG or WebP image under 2 MB.'; return; } this.resetPostImage(); this.postImageFile = file; this.postImagePreview = URL.createObjectURL(file); }
  removePostImage() { this.resetPostImage(); this.removeExistingImage = true; this.editingImageUrl = ''; }
  private resetPostImage() { if (this.postImagePreview) URL.revokeObjectURL(this.postImagePreview); this.postImagePreview = ''; this.postImageFile = null; }

  saveJob() {
    if (this.jobForm.invalid || this.busy) { this.jobForm.markAllAsTouched(); return; }
    const v = this.jobForm.getRawValue();
    const payload: JobRequest = {businessId: v.businessId, title: v.title.trim(), description: v.description.trim(), location: v.location.trim(), contractType: v.contractType, postText: v.postText.trim() || undefined};
    const id = this.editingJobId;
    this.busy = 'job';
    (id ? this.api.updateJob(id, payload) : this.api.createJob(payload)).subscribe({
      next: job => {
        const finish = () => { this.busy = ''; this.closeJobEditor(); this.toast.show(id ? 'Changes saved.' : `${job.title} is live on the job board.`); this.load(); };
        const upload = this.postImageFile ? this.api.uploadJobImage(job.id, this.postImageFile) : null;
        if (this.removeExistingImage && !upload) { this.api.deleteJobImage(job.id).subscribe({next: finish, error: error => { this.busy = ''; this.error = apiError(error, 'Image could not be removed.'); }}); }
        else if (upload) upload.subscribe({next: () => finish(), error: error => { this.busy = ''; this.error = apiError(error, 'Image could not be uploaded.'); }});
        else finish();
      },
      error: error => { this.busy = ''; this.error = apiError(error, 'The role could not be saved.'); }
    });
  }

  setJobState(job: Job, action: 'close' | 'reopen') {
    this.busy = job.id;
    (action === 'close' ? this.api.closeJob(job.id) : this.api.reopenJob(job.id)).subscribe({
      next: updated => { this.busy = ''; Object.assign(job, updated ?? {status: action === 'close' ? 'CLOSED' : 'OPEN'});
        this.toast.show(action === 'close' ? `${job.title} is closed to new applications.` : `${job.title} is open again.`); },
      error: error => { this.busy = ''; this.error = apiError(error, 'The role could not be updated.'); }
    });
  }

  async removeJob(job: Job) {
    const count = job.applicationCount ?? 0;
    const warning = count ? ` Its ${count} application(s) are kept and marked as removed for the candidates.` : '';
    if (!(await this.confirmer.ask({title: `Delete “${job.title}”?`, message: `It disappears from the job board.${warning}`, confirm: 'Delete role', danger: true}))) return;
    this.busy = job.id;
    this.api.deleteJob(job.id).subscribe({
      next: () => { this.busy = ''; this.toast.show(`${job.title} was deleted.`); this.load(); },
      error: error => { this.busy = ''; this.error = apiError(error, 'The role could not be deleted.'); }
    });
  }

  // ---------------------------------------------------------------- applications
  openApplication(app: Application) {
    this.selected = app;
    this.booking = {when: '', duration: 45, link: '', notes: ''};
    this.outsideLink = false;
    this.syncUrl();
  }
  /** Opens the candidate's CV in a new tab (PDF) or downloads it (Word). */
  openCv(app: Application) {
    this.busy = 'cv';
    const tab = window.open('', '_blank');
    this.api.applicationCv(app.id).subscribe({
      next: response => {
        this.busy = '';
        const blob = response.body as Blob;
        const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(response.headers.get('Content-Disposition') ?? '')?.[1];
        if (blob.type === 'application/pdf' && tab) {
          tab.location.href = URL.createObjectURL(blob);
        } else {
          tab?.close();
          saveBlob(blob, decodeURIComponent(name || `CV - ${app.candidateName || 'candidate'}`));
        }
      },
      error: error => { this.busy = ''; tab?.close(); this.toast.show(apiError(error, 'This CV could not be opened.'), 'error'); }
    });
  }
  closeApplication() { this.selected = null; this.syncUrl(); }

  get jobWords() { const t = this.jobForm.controls.description.value.trim(); return t ? t.split(/\s+/).length : 0; }

  // ---------------------------------------------------- drag and drop between stages
  dragging: Application | null = null;
  dropTarget = '';

  dragStart(app: Application, event: DragEvent) {
    this.dragging = app;
    event.dataTransfer?.setData('text/plain', app.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }
  dragEnd() { this.dragging = null; this.dropTarget = ''; }
  dragOver(status: ApplicationStatus, event: DragEvent) {
    if (!this.dragging || this.dragging.status === status) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.dropTarget = status;
  }
  dragLeave(status: ApplicationStatus, event: DragEvent) {
    const lane = event.currentTarget as HTMLElement;
    if (!lane.contains(event.relatedTarget as Node) && this.dropTarget === status) this.dropTarget = '';
  }
  drop(status: ApplicationStatus, event: DragEvent) {
    event.preventDefault();
    const app = this.dragging;
    this.dragEnd();
    if (app) this.move(app, status);
  }

  move(app: Application, status: ApplicationStatus) {
    if (status === app.status) return;
    this.busy = app.id;
    this.api.updateApplication(app.id, status).subscribe({
      next: updated => { Object.assign(app, updated); this.busy = ''; this.toast.show(`${app.candidateName || 'Candidate'} moved to ${LANES.find(l => l.status === status)?.label}. They have been notified.`); },
      error: error => { this.busy = ''; this.toast.show(apiError(error, 'The stage could not be changed.'), 'error'); }
    });
  }

  book(app: Application) {
    if (!this.booking.when) return;
    this.busy = 'book';
    this.interviewApi.create({
      applicationId: app.id, scheduledAt: new Date(this.booking.when).toISOString(), externalMeetingUrl: this.booking.link.trim() || null,
      durationMinutes: this.booking.duration, notes: this.booking.notes.trim() || undefined
    }).subscribe({
      next: interview => {
        this.interviews = [...this.interviews, interview];
        this.busy = '';
        this.toast.show(`Interview booked. ${app.candidateName || 'The candidate'} has been notified.`);
        if (app.status === 'PENDING' || app.status === 'REVIEWING') this.move(app, 'INTERVIEW');
      },
      error: error => { this.busy = ''; this.toast.show(apiError(error, 'The interview could not be booked.'), 'error'); }
    });
  }

  // ---------------------------------------------------------------- company
  newBusiness() { this.businessEditing = 'new'; this.businessForm.reset({name: '', description: '', website: '', industry: '', address: '', city: '', country: 'Tunisia'}); }
  editBusiness(b: Business) {
    this.businessEditing = b.id;
    this.businessForm.reset({name: b.name, description: b.description ?? '', website: b.website ?? '', industry: b.industry ?? '', address: b.address ?? '', city: b.city ?? '', country: b.country ?? ''});
  }
  saveBusiness() {
    if (this.businessForm.invalid || this.busy) { this.businessForm.markAllAsTouched(); return; }
    const v = this.businessForm.getRawValue();
    const payload = {...v, name: v.name.trim()};
    const editing = this.businessEditing && this.businessEditing !== 'new' ? this.businessEditing : '';
    this.busy = 'business';
    (editing ? this.api.updateRecruiterBusiness(editing, payload) : this.api.createRecruiterBusiness(payload)).subscribe({
      next: () => { this.busy = ''; this.businessEditing = ''; this.toast.show(editing ? 'Company saved.' : 'Company added. You can post jobs now.'); this.load(); },
      error: error => { this.busy = ''; this.error = apiError(error, 'The company could not be saved.'); }
    });
  }
}
