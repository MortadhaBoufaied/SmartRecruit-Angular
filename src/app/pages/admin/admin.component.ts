import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of, catchError, map, Observable } from 'rxjs';
import { apiError } from '../../core/api-error';
import { AdminAiEvaluation, Business, Job, Role, UserStatus, UserView } from '../../models/api.models';
import { IdentityApiService } from '../../services/identity-api.service';
import { RecruitmentApiService } from '../../services/recruitment-api.service';
import { IconComponent } from '../../shared/icon.component';
import {CountComponent} from '../../shared/count.component';
import { StatusComponent } from '../../shared/status.component';
import { accountLabel, hue, statusTone, roleLabel as roleName } from '../../shared/labels';
import {ConfirmService} from '../../shared/confirm.service';
import {TipComponent} from '../../shared/tip.component';

type AdminTab = 'overview' | 'users' | 'recruiters' | 'businesses' | 'jobs';
interface Section<T> { data: T; error: string; }

@Component({
  standalone: true,
  imports: [TipComponent, CommonModule, FormsModule, ReactiveFormsModule, RouterLink, IconComponent, CountComponent, StatusComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>Platform overview</h1><p>Review recruiter requests, manage accounts and companies, and moderate job posts.</p></div>
        <button class="btn" type="button" (click)="load()" [disabled]="loading"><sr-icon name="refresh" />Refresh</button>
      </div>

      <sr-tip key="admin" title="Your daily checks">
        Recruiters <strong>can't sign in until you approve them</strong>. Open their proof of employment, then approve or reject. Blocking an account or deactivating a company takes effect immediately.
      </sr-tip>
      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" (click)="error = ''">Dismiss</button></div>
      <div class="alert success" role="status" *ngIf="message"><p>{{ message }}</p></div>
      <div class="alert notice" *ngFor="let e of sectionErrors"><p><strong>{{ e.area }}</strong> {{ e.message }}</p></div>

      <div class="tabs" role="tablist" aria-label="Administration sections">
        <button role="tab" *ngFor="let t of tabs" [attr.aria-selected]="tab === t.id" (click)="setTab(t.id)">
          {{ t.label }}<span class="count" *ngIf="t.count !== undefined">{{ t.count }}</span></button>
      </div>

      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack"><div class="skeleton block" *ngFor="let s of [1,2]"></div></div></div>

      <!-- overview -->
      <ng-container *ngIf="!loading && tab === 'overview'">
        <div class="alert notice" *ngIf="pending.length">
          <p><strong>{{ pending.length }} recruiter {{ pending.length === 1 ? 'request is' : 'requests are' }} waiting for review.</strong> They cannot sign in until you decide.</p>
          <button class="btn btn-sm btn-primary" type="button" (click)="setTab('recruiters')">Review now</button>
        </div>
        <div class="figures">
          <div class="figure"><b>{{ countRole('CANDIDATE') }}</b><span>Candidates</span></div>
          <div class="figure"><b>{{ activeRecruiters.length }}</b><span>Active recruiters</span></div>
          <div class="figure"><b>{{ activeBusinesses }}</b><span>Active companies</span></div>
          <div class="figure"><b>{{ stat('jobsOPEN') }}</b><span>Open roles</span></div>
          <div class="figure accent"><b>{{ stat('applications') }}</b><span>Applications</span></div>
          <div class="figure"><b>{{ stat('applicationsHIRED') }}</b><span>Hires</span></div>
        </div>
        <div class="grid two" style="align-items:start">
          <section class="sheet"><div class="sheet-head"><h2>Newest accounts</h2><button class="btn btn-quiet btn-sm" (click)="setTab('users')">All users</button></div>
            <div class="list"><div class="item" *ngFor="let u of newestUsers">
              <span class="avatar" aria-hidden="true" [attr.data-tone]="hue(u.fullName)">{{ initials(u.fullName) }}</span>
              <div class="item-main"><h3>{{ u.fullName }}</h3><small>{{ roleLabel(u.role) }} · {{ u.email }}</small></div>
              <span class="status" [ngClass]="tone(u.status)">{{ account(u) }}</span></div></div></section>
          <section class="sheet"><div class="sheet-head"><h2>Latest job posts</h2><button class="btn btn-quiet btn-sm" (click)="setTab('jobs')">All jobs</button></div>
            <div class="list"><div class="item" *ngFor="let j of jobs.slice(0, 6)">
              <div class="item-main"><h3>{{ j.title }}</h3><small>{{ j.businessName || businessName(j.businessId) }} · {{ j.applicationCount ?? 0 }} applicants</small></div>
              <sr-status [value]="j.status" /></div></div></section>
        </div>
      </ng-container>

      <!-- users -->
      <section class="sheet" *ngIf="!loading && tab === 'users'">
        <div class="sheet-head">
          <div class="row grow">
            <input type="search" [(ngModel)]="userQuery" placeholder="Search by name or email" aria-label="Search users" style="max-width:320px">
            <select [(ngModel)]="roleFilter" aria-label="Role" style="max-width:190px"><option value="">Every role</option><option value="CANDIDATE">Candidates</option><option value="RECRUITER">Recruiters</option><option value="PLATFORM_ADMINISTRATOR">Administrators</option></select>
            <select [(ngModel)]="statusFilter" aria-label="Status" style="max-width:190px"><option value="">Every status</option><option value="ACTIVE">Active</option><option value="PENDING">Awaiting review</option><option value="REJECTED">Rejected</option><option value="INACTIVE">Blocked</option></select>
          </div>
          <small>{{ filteredUsers.length }} of {{ users.length }}</small>
        </div>
        <div class="table-wrap">
          <table><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Joined</th><th></th></tr></thead>
            <tbody><tr *ngFor="let u of filteredUsers; trackBy: trackUser">
              <td><div class="row" style="flex-wrap:nowrap"><span class="avatar" aria-hidden="true" [attr.data-tone]="hue(u.fullName)">{{ initials(u.fullName) }}</span><div><div class="cell-title">{{ u.fullName }}</div><small>{{ u.email }}</small></div></div></td>
              <td>{{ roleLabel(u.role) }}</td>
              <td><span class="status" [ngClass]="tone(u.status)">{{ account(u) }}</span></td>
              <td><small>{{ u.createdAt | date:'d MMM y' }}</small></td>
              <td><div class="row end" *ngIf="u.id !== myId && u.role !== 'PLATFORM_ADMINISTRATOR'">
                <button class="btn btn-sm" *ngIf="u.status === 'ACTIVE'" (click)="setStatus(u, 'INACTIVE')" [disabled]="busyId === u.id">Block</button>
                <button class="btn btn-sm" *ngIf="u.status === 'INACTIVE'" (click)="setStatus(u, 'ACTIVE')" [disabled]="busyId === u.id">Unblock</button>
                <button class="btn btn-sm" *ngIf="u.status === 'PENDING'" (click)="setTab('recruiters')">Review</button></div></td>
            </tr></tbody></table>
        </div>
      </section>

      <!-- recruiter review -->
      <ng-container *ngIf="!loading && tab === 'recruiters'">
        <section class="sheet">
          <div class="sheet-head"><div><h2>Waiting for review</h2><p>Open the proof of employment, then approve or reject. The recruiter can sign in once approved.</p></div></div>
          <div class="list" *ngIf="pending.length; else noPending">
            <div class="item" *ngFor="let u of pending">
              <span class="avatar" aria-hidden="true" [attr.data-tone]="hue(u.fullName)">{{ initials(u.fullName) }}</span>
              <div class="item-main"><h3>{{ u.fullName }}</h3><small>{{ u.email }} · requested {{ u.createdAt | date:'d MMM y' }}</small></div>
              <div class="row">
                <button class="btn btn-sm" (click)="proof(u)" [disabled]="busyId === u.id"><sr-icon name="file" />Proof</button>
                <button class="btn btn-sm btn-primary" (click)="approve(u)" [disabled]="busyId === u.id">Approve</button>
                <button class="btn btn-sm btn-danger" (click)="reject(u)" [disabled]="busyId === u.id">Reject</button>
              </div>
            </div>
          </div>
          <ng-template #noPending><div class="empty"><span class="empty-mark"><sr-icon name="check" /></span><h3>No requests waiting</h3><p>New recruiter sign-ups appear here.</p></div></ng-template>
        </section>
        <section class="sheet" *ngIf="reviewed.length">
          <div class="sheet-head"><h2>Reviewed recruiters</h2></div>
          <div class="list"><div class="item" *ngFor="let u of reviewed">
            <div class="item-main"><h3>{{ u.fullName }}</h3><small>{{ u.email }}</small></div>
            <span class="status" [ngClass]="tone(u.status)">{{ account(u) }}</span>
            <button class="btn btn-sm" *ngIf="u.status === 'REJECTED'" (click)="approve(u)" [disabled]="busyId === u.id">Approve after all</button>
          </div></div>
        </section>
      </ng-container>

      <!-- businesses -->
      <ng-container *ngIf="!loading && tab === 'businesses'">
        <section class="sheet">
          <div class="table-wrap" *ngIf="businesses.length; else noBiz">
            <table><thead><tr><th>Company</th><th>Owner</th><th class="num">Roles</th><th>Status</th><th></th></tr></thead>
              <tbody><tr *ngFor="let b of businesses">
                <td><div class="cell-title">{{ b.name }}</div><small>{{ b.industry }}{{ b.industry && b.city ? ' · ' : '' }}{{ b.city }}</small></td>
                <td><small>{{ b.ownerUserId ? userName(b.ownerUserId) : 'No owner' }}</small></td>
                <td class="num">{{ jobsFor(b.id) }}</td>
                <td><sr-status [value]="b.status" /></td>
                <td><div class="row end">
                  <button class="btn btn-sm btn-danger" *ngIf="b.status === 'ACTIVE'" (click)="removeBusiness(b)" [disabled]="busyId === b.id">Deactivate</button>
                  <button class="btn btn-sm" *ngIf="b.status === 'INACTIVE'" (click)="reactivateBusiness(b)" [disabled]="busyId === b.id">Reactivate</button></div></td>
              </tr></tbody></table>
          </div>
          <ng-template #noBiz><div class="empty"><p>No companies yet. Recruiters create their company when they post their first job.</p></div></ng-template>
        </section>
        <section class="sheet">
          <div class="sheet-head"><div><h2>Create a company for a recruiter</h2><p>Useful when a recruiter asks for help setting up.</p></div></div>
          <form class="sheet-body form" [formGroup]="form" (ngSubmit)="createBusiness()">
            <div class="form-grid">
              <label class="field"><span>Recruiter</span><select formControlName="ownerUserId"><option value="" disabled>Choose a recruiter</option>
                <option *ngFor="let r of activeRecruiters" [value]="r.id">{{ r.fullName }} ({{ r.email }})</option></select></label>
              <label class="field"><span>Company name</span><input formControlName="name"></label>
              <label class="field"><span>Industry</span><input formControlName="industry"></label>
              <label class="field"><span>Website</span><input formControlName="website"></label>
              <label class="field"><span>City</span><input formControlName="city"></label>
              <label class="field"><span>Country</span><input formControlName="country"></label>
              <label class="field full"><span>Description</span><textarea formControlName="description" rows="3" maxlength="2000"></textarea>
                <sr-count [value]="form.controls.description.value" [max]="2000" /></label>
            </div>
            <div class="row end"><button class="btn btn-primary" type="submit" [disabled]="busyId === 'business' || form.invalid">Create company</button></div>
          </form>
        </section>
      </ng-container>

      <!-- jobs -->
      <section class="sheet" *ngIf="!loading && tab === 'jobs'">
        <div class="sheet-head">
          <div class="row grow">
            <input type="search" [(ngModel)]="jobQuery" placeholder="Search title or location" aria-label="Search jobs" style="max-width:320px">
            <select [(ngModel)]="jobStatusFilter" aria-label="Status" style="max-width:190px"><option value="">Every status</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option><option value="DELETED">Deleted</option></select>
          </div>
          <small>{{ filteredJobs.length }} of {{ jobs.length }}</small>
        </div>
        <div class="table-wrap">
          <table><thead><tr><th>Role</th><th>Company</th><th class="num">Applicants</th><th>Status</th><th>Posted</th><th></th></tr></thead>
            <tbody><tr *ngFor="let j of filteredJobs">
              <td><div class="cell-title">{{ j.title }}</div><small>{{ j.location }}</small></td>
              <td>{{ j.businessName || businessName(j.businessId) }}</td>
              <td class="num">{{ j.applicationCount ?? 0 }}</td>
              <td><sr-status [value]="j.status" /></td>
              <td><small>{{ j.createdAt | date:'d MMM y' }}</small></td>
              <td><div class="row end">
                <a class="btn btn-quiet btn-sm" *ngIf="j.status === 'OPEN'" [routerLink]="['/jobs', j.id]">View</a>
                <button class="btn btn-sm btn-danger" *ngIf="j.status === 'OPEN'" (click)="closeJob(j)" [disabled]="busyId === j.id">Close</button></div></td>
            </tr></tbody></table>
        </div>
      </section>
    </div>
  `
})
export class AdminComponent implements OnInit {
  tab: AdminTab = 'overview';
  users: UserView[] = [];
  businesses: Business[] = [];
  jobs: Job[] = [];
  stats: Record<string, number> = {};
  sectionErrors: {area: string; message: string}[] = [];
  loading = true;
  busyId = '';
  message = '';
  error = '';
  userQuery = ''; roleFilter = ''; statusFilter = '';
  jobQuery = ''; jobStatusFilter = '';
  readonly myId: string;
  form = this.fb.nonNullable.group({ ownerUserId: ['', Validators.required], name: ['', [Validators.required, Validators.maxLength(180)]], description: [''], website: [''], industry: [''], address: [''], city: [''], country: [''], status: ['ACTIVE'] });

  constructor(private readonly confirmer: ConfirmService, private readonly fb: FormBuilder, private readonly identity: IdentityApiService, private readonly recruitment: RecruitmentApiService,
              private readonly route: ActivatedRoute, private readonly router: Router) {
    this.myId = (() => { try { const t = sessionStorage.getItem('smartrecruit.access_token'); return t ? JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).user_id ?? '' : ''; } catch { return ''; } })();
  }

  get tabs(): {id: AdminTab; label: string; count?: number}[] {
    return [{id: 'overview', label: 'Overview'}, {id: 'users', label: 'Users', count: this.users.length}, {id: 'recruiters', label: 'Recruiter requests', count: this.pending.length},
            {id: 'businesses', label: 'Companies', count: this.businesses.length}, {id: 'jobs', label: 'Jobs', count: this.jobs.length}];
  }

  ngOnInit() {
    const t = this.route.snapshot.queryParamMap.get('tab') as AdminTab | null;
    if (t && ['overview','users','recruiters','businesses','jobs'].includes(t)) this.tab = t;
    this.load();
  }

  get pending() { return this.users.filter(u => u.role === 'RECRUITER' && u.status === 'PENDING'); }
  get reviewed() { return this.users.filter(u => u.role === 'RECRUITER' && u.status !== 'PENDING'); }
  get activeRecruiters() { return this.users.filter(u => u.role === 'RECRUITER' && u.status === 'ACTIVE'); }
  get activeBusinesses() { return this.businesses.filter(b => b.status === 'ACTIVE').length; }
  get filteredUsers() {
    const q = this.userQuery.trim().toLowerCase();
    return this.users.filter(u => (!this.roleFilter || u.role === this.roleFilter) && (!this.statusFilter || u.status === this.statusFilter)
      && (!q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)));
  }
  get filteredJobs() {
    const q = this.jobQuery.trim().toLowerCase();
    return this.jobs.filter(j => (!this.jobStatusFilter || j.status === this.jobStatusFilter)
      && (!q || j.title.toLowerCase().includes(q) || (j.location || '').toLowerCase().includes(q)));
  }
  get newestUsers() { return [...this.users].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6); }
  account(u: UserView) { return accountLabel(u.status, u.role); }
  tone(status: string) { return statusTone(status === 'PENDING' ? 'SCHEDULED' : status === 'REJECTED' || status === 'INACTIVE' ? 'CANCELLED' : status); }
  countRole(role: Role) { return this.users.filter(u => u.role === role).length; }
  stat(key: string) { return this.stats[key] ?? 0; }
  jobsFor(businessId: string) { return this.jobs.filter(j => j.businessId === businessId).length; }
  setTab(tab: AdminTab) { this.tab = tab; this.error = ''; this.message = ''; void this.router.navigate([], {queryParams: {tab}, replaceUrl: true}); }
  trackUser(_: number, user: UserView) { return user.id; }
  roleLabel(role: string) { return roleName(role); }
  statusLabel(status: string) { return status.charAt(0) + status.slice(1).toLowerCase(); }
  statusClass(status: string) { return status === 'ACTIVE' ? 'success' : status === 'PENDING' ? 'warning' : status === 'REJECTED' ? 'danger' : 'neutral'; }
  readonly hue = hue;
  initials(name: string) { return (name || '?').split(/\s+/).slice(0,2).map(part => part[0]?.toUpperCase()).join(''); }
  userName(id: string) { const u = this.users.find(x => x.id === id); return u ? u.fullName : `User ${id?.slice(0,8)}`; }
  ownerName(id: string) { const owner = this.users.find(user => user.id === id); return owner ? `${owner.fullName} · ${owner.email}` : `Owner ${id.slice(0,8)}`; }
  businessName(id: string) { return this.businesses.find(b => b.id === id)?.name ?? '—'; }

  load() {
    this.loading = true; this.error = ''; this.sectionErrors = [];
    const safe = <T>(area: string, source: Observable<T>, empty: T) => source.pipe(
      map(data => ({data, error: ''} as Section<T>)),
      catchError(err => of({data: empty, error: `${area}: ${apiError(err, 'could not be loaded.')}`} as Section<T>)));
    forkJoin({
      users: safe('Accounts', this.identity.users(), [] as UserView[]),
      businesses: safe('Businesses', this.recruitment.businesses(), [] as Business[]),
      jobs: safe('Job offers', this.recruitment.adminJobs(), [] as Job[]),
      stats: safe('Recruitment statistics', this.recruitment.adminStats(), {} as Record<string, number>)
    }).subscribe(result => {
      this.users = result.users.data; this.businesses = result.businesses.data; this.jobs = result.jobs.data; this.stats = result.stats.data;
      this.sectionErrors = Object.values(result).filter(r => r.error).map(r => { const [area, ...rest] = r.error.split(': '); return {area, message: rest.join(': ')}; });
      this.loading = false;
    });
  }

  setStatus(user: UserView, status: UserStatus) {
    if (user.status === status || this.busyId) return;
    const previous = user.status;
    this.busyId = user.id; this.error = '';
    this.identity.status(user.id, status).subscribe({ next: updated => { Object.assign(user, updated); this.busyId = ''; this.flash(`${user.fullName} is now ${this.account(updated).toLowerCase()}.`); },
      error: error => { user.status = previous; this.error = apiError(error, 'Could not update this account.'); this.busyId = ''; } });
  }
  approve(user: UserView) {
    if (this.busyId) return;
    this.busyId = user.id; this.error = '';
    this.identity.approve(user.id).subscribe({ next: updated => { Object.assign(user, updated); this.busyId = ''; this.flash(`${user.fullName} can now use recruiter tools.`); }, error: error => { this.error = apiError(error, 'Could not approve this recruiter.'); this.busyId = ''; } });
  }
  async reject(user: UserView) {
    if (this.busyId || !(await this.confirmer.ask({title: `Reject the request from ${user.fullName}?`, message: 'They will not be able to sign in as a recruiter.', confirm: 'Reject request', danger: true}))) return;
    this.busyId = user.id; this.error = '';
    this.identity.reject(user.id).subscribe({ next: updated => { Object.assign(user, updated); this.busyId = ''; this.flash('Recruiter request rejected.'); }, error: error => { this.error = apiError(error, 'Could not reject this recruiter.'); this.busyId = ''; } });
  }
  proof(user: UserView) {
    if (this.busyId) return;
    const popup = window.open('', '_blank');
    this.busyId = user.id; this.error = '';
    this.identity.proof(user.id).subscribe({
      next: response => {
        const url = URL.createObjectURL(response.body as Blob);
        if (popup) { popup.location.href = url; } else { window.location.href = url; }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        this.busyId = '';
      },
      error: error => { popup?.close(); this.error = apiError(error, 'The proof of employment could not be opened.'); this.busyId = ''; }
    });
  }
  createBusiness() {
    if (this.form.invalid || this.busyId) { this.form.markAllAsTouched(); return; }
    this.busyId = 'business'; this.error = '';
    const value = this.form.getRawValue();
    this.recruitment.createBusiness({...value, name: value.name.trim()} as Partial<Business>).subscribe({ next: business => { this.busyId = ''; this.businesses = [business, ...this.businesses]; this.form.reset({ownerUserId:'',name:'',description:'',website:'',industry:'',address:'',city:'',country:'',status:'ACTIVE'}); this.flash('Business profile created.'); }, error: error => { this.error = apiError(error, 'Could not create the business profile.'); this.busyId = ''; } });
  }
  async removeBusiness(business: Business) {
    if (this.busyId || !(await this.confirmer.ask({title: `Deactivate ${business.name}?`, message: 'Its open roles close and its recruiter can no longer post under it.', confirm: 'Deactivate company', danger: true}))) return;
    this.busyId = business.id; this.error = '';
    this.recruitment.deactivateBusiness(business.id).subscribe({ next: () => { business.status = 'INACTIVE'; this.busyId = ''; this.flash(`${business.name} deactivated.`); }, error: error => { this.error = apiError(error, 'Could not deactivate this business.'); this.busyId = ''; } });
  }
  reactivateBusiness(business: Business) {
    if (this.busyId) return;
    this.busyId = business.id;
    this.recruitment.updateBusiness(business.id, {status: 'ACTIVE'}).subscribe({ next: updated => { Object.assign(business, updated); this.busyId = ''; this.flash(`${business.name} reactivated.`); }, error: error => { this.error = apiError(error, 'Could not reactivate this business.'); this.busyId = ''; } });
  }
  async closeJob(job: Job) {
    if (this.busyId || !(await this.confirmer.ask({title: `Close “${job.title}”?`, message: 'It will disappear from public search.', confirm: 'Close role'}))) return;
    this.busyId = job.id;
    this.recruitment.adminCloseJob(job.id).subscribe({ next: updated => { Object.assign(job, updated); this.busyId = ''; this.flash('Offer closed.'); }, error: error => { this.error = apiError(error, 'Could not close this offer.'); this.busyId = ''; } });
  }

  private flash(message: string) { this.message = message; this.error = ''; window.setTimeout(() => { if (this.message === message) this.message = ''; }, 5000); }
}
