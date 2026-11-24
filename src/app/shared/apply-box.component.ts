import {NgFor, NgIf} from '@angular/common';
import {Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {apiError} from '../core/api-error';
import {ApiStatusService} from '../core/api-status.service';
import {AuthService} from '../core/auth.service';
import {CandidateCv, Job} from '../models/api.models';
import {CvApiService} from '../services/cv-api.service';
import {RecruitmentApiService} from '../services/recruitment-api.service';
import {CountComponent} from './count.component';
import {IconComponent} from './icon.component';

/** Everything needed to apply to one role, for every kind of visitor. Used on the job page and in the board preview. */
@Component({
  selector: 'sr-apply-box',
  standalone: true,
  imports: [NgIf, NgFor, FormsModule, RouterLink, IconComponent, CountComponent],
  template: `
    <div class="stack" id="apply">
      <ng-container *ngIf="!auth.authenticated()">
        <p>Create a free candidate account to apply with your CV and follow every step of your application.</p>
        <a class="btn btn-primary btn-block" routerLink="/login" [queryParams]="{mode: 'signup', returnUrl: '/jobs/' + job.id}">Create an account to apply</a>
        <a class="btn btn-block" routerLink="/login" [queryParams]="{returnUrl: '/jobs/' + job.id}">I already have an account</a>
      </ng-container>

      <p *ngIf="auth.authenticated() && !auth.hasRole('CANDIDATE')" class="muted">
        Only candidate accounts can apply. You are viewing this role as {{ auth.hasRole('RECRUITER') ? 'a recruiter' : 'an administrator' }}.</p>

      <ng-container *ngIf="auth.hasRole('CANDIDATE')">
        <ng-container *ngIf="applied; else form">
          <div class="alert success"><sr-icon name="check" /><p><strong>Application sent.</strong> The recruiter reviews it next; you'll get a notification at every step.</p></div>
          <a class="btn btn-block" routerLink="/applications">Follow my application</a>
        </ng-container>
        <ng-template #form>
          <ng-container *ngIf="!loadingCvs && cvs.length">
            <label class="field"><span>CV to send</span>
              <select [id]="'apply-cv-' + job.id" [(ngModel)]="cvId">
                <option *ngFor="let cv of cvs" [value]="cv.id">{{ cv.originalFilename }}</option>
              </select>
            </label>
            <button class="link-btn" type="button" *ngIf="!writing" (click)="writing = true" style="justify-self:start">+ Add a message to the recruiter</button>
            <label class="field" *ngIf="writing"><span>Message to the recruiter <span class="hint">optional</span></span>
              <textarea [(ngModel)]="message" maxlength="5000" rows="4" placeholder="Why this role, and what you would bring to it."></textarea>
              <sr-count [value]="message" [max]="5000" />
            </label>
            <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p></div>
            <button class="btn btn-primary btn-lg btn-block" type="button" [disabled]="sending || !cvId" (click)="apply()">
              <sr-icon name="arrow" *ngIf="!sending" />{{ sending ? 'Sending…' : 'Send application' }}</button>
            <small>The recruiter sees your name, your email and your message.</small>
          </ng-container>
          <ng-container *ngIf="!loadingCvs && !cvs.length">
            <p>You need a CV to apply. Upload one, then come back to this role: it takes a minute.</p>
            <a class="btn btn-primary btn-block" routerLink="/cvs" [queryParams]="{returnUrl: '/jobs/' + job.id}"><sr-icon name="upload" />Upload a CV</a>
          </ng-container>
          <div class="skeleton line" *ngIf="loadingCvs" style="height:42px"></div>
        </ng-template>
      </ng-container>
    </div>`
})
export class ApplyBoxComponent implements OnInit, OnChanges {
  @Input({required: true}) job!: Job;
  @Input() applied = false;
  @Output() appliedChange = new EventEmitter<boolean>();

  cvs: CandidateCv[] = [];
  cvId = '';
  message = '';
  writing = false;
  sending = false;
  loadingCvs = false;
  error = '';

  constructor(public readonly auth: AuthService, private readonly cvApi: CvApiService,
              private readonly api: RecruitmentApiService, private readonly status: ApiStatusService) {}

  /** A new role in the same panel starts from a clean form. */
  ngOnChanges(changes: SimpleChanges) {
    if (changes['job'] && !changes['job'].firstChange) { this.error = ''; this.message = ''; this.writing = false; }
  }

  ngOnInit() {
    if (!this.auth.hasRole('CANDIDATE')) return;
    this.loadingCvs = true;
    this.cvApi.list().subscribe({
      next: items => { this.cvs = items.filter(cv => cv.status === 'ACTIVE'); this.cvId = this.cvs[0]?.id ?? ''; this.loadingCvs = false; },
      error: () => { this.loadingCvs = false; }
    });
  }

  apply() {
    if (!this.cvId || this.sending) return;
    this.sending = true; this.error = '';
    this.api.apply(this.job.id, this.cvId, this.message.trim()).subscribe({
      next: () => { this.sending = false; this.markApplied(); this.status.show(`Application sent for ${this.job.title}.`); },
      error: error => {
        this.sending = false;
        this.error = apiError(error, 'Your application could not be sent.');
        if (/already applied/i.test(this.error)) { this.error = ''; this.markApplied(); }
      }
    });
  }

  private markApplied() { this.applied = true; this.message = ''; this.writing = false; this.appliedChange.emit(true); }
}
