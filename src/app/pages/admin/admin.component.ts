import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of, catchError, map, Observable } from 'rxjs';
import { apiError } from '../../core/api-error';
import { Business, Job, Role, UserStatus, UserView } from '../../models/api.models';
import { IdentityApiService } from '../../services/identity-api.service';
import { RecruitmentApiService } from '../../services/recruitment-api.service';

type AdminTab = 'overview' | 'users' | 'recruiters' | 'businesses' | 'jobs';
interface Section<T> { data: T; error: string; }

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="page-intro"><span class="page-kicker">PLATFORM ADMINISTRATION</span><h1>Keep the marketplace healthy.</h1><p>Approve recruiters, manage accounts and businesses, and moderate published job offers.</p></div>

    <div class="tabs admin-tabs" role="tablist" aria-label="Administration sections">
      <button *ngFor="let t of tabs" type="button" role="tab" [attr.aria-selected]="tab===t.id" [class.active]="tab===t.id" (click)="setTab(t.id)">
        {{t.label}} <span *ngIf="t.id==='recruiters' && pending.length" class="tab-attention">{{pending.length}}</span><span *ngIf="t.count!==undefined && !(t.id==='recruiters' && pending.length)">{{t.count}}</span>
      </button>
    </div>

    <div class="auth-message success" role="status" *ngIf="message">{{message}}</div>
    <div class="alert-error" role="alert" *ngIf="error"><span>{{error}}</span><button class="secondary" type="button" (click)="error=''">Dismiss</button></div>
    <div class="state" *ngIf="loading"><span class="loading-dots" aria-hidden="true"></span>Loading administration data…</div>

    <!-- OVERVIEW -->
    <section *ngIf="!loading && tab==='overview'" aria-label="Platform overview">
      <div class="service-warnings" *ngIf="sectionErrors.length">
        <div class="alert-info" *ngFor="let e of sectionErrors"><strong>{{e.area}}:</strong> {{e.message}} <button class="link-button" type="button" (click)="load()">Retry</button></div>
      </div>
      <div class="admin-kpis">
        <button type="button" class="admin-kpi" (click)="setTab('users')"><small>Platform users</small><strong>{{users.length}}</strong><span>{{countRole('CANDIDATE')}} candidates · {{countRole('RECRUITER')}} recruiters</span></button>
        <button type="button" class="admin-kpi attention" [class.calm]="!pending.length" (click)="setTab('recruiters')"><small>Recruiters awaiting review</small><strong>{{pending.length}}</strong><span>{{pending.length ? 'Action needed' : 'Queue is clear'}}</span></button>
        <button type="button" class="admin-kpi" (click)="setTab('businesses')"><small>Business profiles</small><strong>{{businesses.length}}</strong><span>{{activeBusinesses}} active</span></button>
        <button type="button" class="admin-kpi" (click)="setTab('jobs')"><small>Published offers</small><strong>{{stat('jobsPUBLISHED')}}</strong><span>{{stat('applications')}} applications in total</span></button>
      </div>
      <div class="split admin-overview-split">
        <article class="panel">
          <div class="section-heading"><div><h2>Recruiter requests</h2><p>Newest registrations waiting for approval.</p></div><button class="link-button" type="button" (click)="setTab('recruiters')">Open queue →</button></div>
          <div class="empty-state compact-empty" *ngIf="!pending.length"><h3>Nothing to review</h3><p>New recruiter registrations will appear here.</p></div>
          <ul class="admin-mini-list" *ngIf="pending.length">
            <li *ngFor="let user of pending.slice(0,5)"><span class="avatar-light">{{initials(user.fullName)}}</span><div><strong>{{user.fullName}}</strong><small>{{user.email}} · {{user.createdAt | date:'mediumDate'}}</small></div><button class="primary small" type="button" (click)="approve(user)" [disabled]="busyId===user.id">Approve</button></li>
          </ul>
        </article>
        <article class="panel">
          <div class="section-heading"><div><h2>Newest accounts</h2><p>Recently created users across all roles.</p></div><button class="link-button" type="button" (click)="setTab('users')">All users →</button></div>
          <ul class="admin-mini-list">
            <li *ngFor="let user of users.slice(0,6)"><span class="avatar-light">{{initials(user.fullName)}}</span><div><strong>{{user.fullName}}</strong><small>{{roleLabel(user.role)}} · {{user.email}}</small></div><span class="pill" [ngClass]="statusClass(user.status)">{{statusLabel(user.status)}}</span></li>
          </ul>
        </article>
      </div>
      <div class="card-grid admin-shortcuts">
        <article class="feature-card"><span class="feature-icon" aria-hidden="true">◇</span><h3>Plans & subscriptions</h3><p>Create plans, change prices and manage recruiter subscriptions.</p><a class="button secondary" routerLink="/subscriptions">Manage plans</a></article>
        <article class="feature-card"><span class="feature-icon" aria-hidden="true">⌕</span><h3>Public job board</h3><p>See exactly what candidates see when they search for roles.</p><a class="button secondary" routerLink="/jobs">Open job board</a></article>
        <article class="feature-card"><span class="feature-icon" aria-hidden="true">▦</span><h3>Moderate offers</h3><p>Close published offers that break the platform rules.</p><button class="button secondary" type="button" (click)="setTab('jobs')">Review offers</button></article>
      </div>
    </section>

    <!-- USERS -->
    <section *ngIf="!loading && tab==='users'" aria-label="Platform users">
      <div class="section-heading"><div><h2>Platform users</h2><p>Search accounts and control who can sign in.</p></div></div>
      <div class="admin-filters">
        <input type="search" [(ngModel)]="userQuery" placeholder="Search by name or email" aria-label="Search users">
        <select [(ngModel)]="roleFilter" aria-label="Filter by role"><option value="">All roles</option><option value="CANDIDATE">Candidates</option><option value="RECRUITER">Recruiters</option><option value="PLATFORM_ADMINISTRATOR">Administrators</option></select>
        <select [(ngModel)]="statusFilter" aria-label="Filter by status"><option value="">Any status</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="REJECTED">Rejected</option><option value="INACTIVE">Inactive</option></select>
      </div>
      <div class="empty-state compact-empty" *ngIf="!filteredUsers.length"><h3>No users match these filters</h3></div>
      <div class="table-wrap" *ngIf="filteredUsers.length"><table><thead><tr><th>User</th><th>Role</th><th>Joined</th><th>Status</th><th>Account access</th></tr></thead><tbody>
        <tr *ngFor="let user of filteredUsers; trackBy: trackUser">
          <td><strong>{{user.fullName}}</strong><small>{{user.email}}</small><small *ngIf="user.city || user.country">{{user.city}}{{user.city && user.country ? ', ' : ''}}{{user.country}}</small></td>
          <td>{{roleLabel(user.role)}}</td>
          <td>{{user.createdAt | date:'mediumDate'}}</td>
          <td><span class="pill" [ngClass]="statusClass(user.status)">{{statusLabel(user.status)}}</span></td>
          <td><select [ngModel]="user.status" (ngModelChange)="setStatus(user,$event)" [disabled]="busyId===user.id || user.id===myId" [attr.aria-label]="'Account status for '+user.fullName" [title]="user.id===myId ? 'You cannot change your own status' : ''"><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="REJECTED">Rejected</option><option value="INACTIVE">Inactive (blocked)</option></select></td>
        </tr></tbody></table></div>
    </section>

    <!-- RECRUITERS -->
    <section *ngIf="!loading && tab==='recruiters'" aria-label="Recruiter approval queue">
      <div class="section-heading"><div><h2>Recruiter review</h2><p>Check the employment proof before giving access to recruiter tools.</p></div><span class="role-pill" *ngIf="pending.length">{{pending.length}} awaiting review</span></div>
      <div class="empty-state" *ngIf="!pending.length"><div class="empty-illustration" aria-hidden="true">✓</div><h3>Review queue is clear</h3><p>New recruiter registrations will appear here.</p></div>
      <div class="review-grid" *ngIf="pending.length"><article class="review-card" *ngFor="let user of pending; trackBy: trackUser"><div class="review-person"><span class="avatar-light">{{initials(user.fullName)}}</span><div><h3>{{user.fullName}}</h3><p>{{user.email}}</p><small>Requested access {{user.createdAt | date:'mediumDate'}}</small></div><span class="pill warning">Review required</span></div><div class="review-note"><strong>Employment proof</strong><p>Open the uploaded document to confirm the applicant works for a hiring organization.</p></div><div class="actions"><button class="secondary" type="button" (click)="proof(user)" [disabled]="busyId===user.id">View proof</button><button class="danger" type="button" (click)="reject(user)" [disabled]="busyId===user.id">Reject</button><button class="primary" type="button" (click)="approve(user)" [disabled]="busyId===user.id">{{busyId===user.id?'Saving…':'Approve recruiter'}}</button></div></article></div>
      <ng-container *ngIf="reviewed.length">
        <div class="section-heading"><div><h2>Reviewed recruiters</h2><p>Change a decision at any time.</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Recruiter</th><th>Status</th><th></th></tr></thead><tbody><tr *ngFor="let user of reviewed; trackBy: trackUser"><td><strong>{{user.fullName}}</strong><small>{{user.email}}</small></td><td><span class="pill" [ngClass]="statusClass(user.status)">{{statusLabel(user.status)}}</span></td><td class="row-actions"><button class="link-button" type="button" (click)="proof(user)">Proof</button><button class="link-button" type="button" *ngIf="user.status!=='ACTIVE'" (click)="approve(user)">Approve</button><button class="link-button danger-text" type="button" *ngIf="user.status==='ACTIVE'" (click)="setStatus(user,'INACTIVE')">Block</button></td></tr></tbody></table></div>
      </ng-container>
    </section>

    <!-- BUSINESSES -->
    <section *ngIf="!loading && tab==='businesses'" aria-label="Business management">
      <div class="section-heading"><div><h2>Business profiles</h2><p>Each business is managed by one active recruiter.</p></div></div>
      <div class="split admin-business-layout">
        <form class="panel form-stack" [formGroup]="form" (ngSubmit)="createBusiness()">
          <div><span class="eyebrow">NEW BUSINESS</span><h2>Create a business</h2><p class="muted">Choose the recruiter who will manage roles for this organization.</p></div>
          <label>Business owner<select formControlName="ownerUserId"><option value="">Choose an active recruiter</option><option *ngFor="let recruiter of activeRecruiters" [value]="recruiter.id">{{recruiter.fullName}} · {{recruiter.email}}</option></select></label>
          <p class="input-hint" *ngIf="!activeRecruiters.length">There are no active recruiters yet. Approve a recruiter first.</p>
          <label>Business name<input formControlName="name" placeholder="Organization name"></label>
          <div class="grid2"><label>Industry<input formControlName="industry" placeholder="Industry"></label><label>Website<input formControlName="website" type="url" placeholder="https://example.com"></label></div>
          <label>Description<textarea formControlName="description" placeholder="A short introduction for candidates"></textarea></label>
          <div class="grid2"><label>City<input formControlName="city"></label><label>Country<input formControlName="country"></label></div>
          <label>Address<input formControlName="address"></label>
          <button class="primary" type="submit" [disabled]="form.invalid || !activeRecruiters.length || busyId==='business'">{{busyId==='business'?'Creating…':'Create business'}}</button>
        </form>
        <div class="business-list"><div class="empty-state" *ngIf="!businesses.length"><div class="empty-illustration" aria-hidden="true">◎</div><h3>No businesses yet</h3><p>Business profiles created by recruiters or by you appear here.</p></div>
          <article class="business-card" *ngFor="let business of businesses"><div class="business-card-top"><span class="job-company-mark">{{business.name.slice(0,1).toUpperCase()}}</span><span class="pill" [ngClass]="business.status==='ACTIVE'?'success':'neutral'">{{business.status === 'ACTIVE' ? 'Active' : 'Inactive'}}</span></div><h3>{{business.name}}</h3><p>{{business.description || business.industry || 'Business profile'}}</p><div class="business-meta"><span>{{ownerName(business.ownerUserId)}}</span><span *ngIf="business.city || business.country">{{business.city}}{{business.city && business.country?', ':''}}{{business.country}}</span><span>{{jobsFor(business.id)}} offers</span></div>
            <div class="actions"><button class="danger" type="button" *ngIf="business.status==='ACTIVE'" (click)="removeBusiness(business)" [disabled]="busyId===business.id">{{busyId===business.id?'Updating…':'Deactivate'}}</button><button class="secondary" type="button" *ngIf="business.status!=='ACTIVE'" (click)="reactivateBusiness(business)" [disabled]="busyId===business.id">Reactivate</button></div></article></div>
      </div>
    </section>

    <!-- JOBS -->
    <section *ngIf="!loading && tab==='jobs'" aria-label="Job offer moderation">
      <div class="section-heading"><div><h2>Job offers</h2><p>Every offer on the platform. Close a published offer to remove it from public search.</p></div></div>
      <div class="admin-filters">
        <input type="search" [(ngModel)]="jobQuery" placeholder="Search by title or location" aria-label="Search offers">
        <select [(ngModel)]="jobStatusFilter" aria-label="Filter by status"><option value="">All statuses</option><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option><option value="CLOSED">Closed</option><option value="EXPIRED">Expired</option></select>
      </div>
      <div class="empty-state compact-empty" *ngIf="!filteredJobs.length"><h3>No offers to show</h3></div>
      <div class="table-wrap" *ngIf="filteredJobs.length"><table><thead><tr><th>Offer</th><th>Business</th><th>Recruiter</th><th>Status</th><th></th></tr></thead><tbody>
        <tr *ngFor="let job of filteredJobs"><td><strong>{{job.title}}</strong><small>{{job.location || 'No location'}} · {{job.contractType || 'Type not set'}} · {{job.createdAt | date:'mediumDate'}}</small></td><td>{{businessName(job.businessId)}}</td><td>{{userName(job.createdByUserId)}}</td><td><span class="pill" [ngClass]="job.status==='PUBLISHED'?'success':job.status==='DRAFT'?'':'neutral'">{{statusLabel(job.status)}}</span></td><td class="row-actions"><button class="link-button danger-text" type="button" *ngIf="job.status==='PUBLISHED'" (click)="closeJob(job)" [disabled]="busyId===job.id">Close offer</button></td></tr>
      </tbody></table></div>
    </section>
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

  constructor(private readonly fb: FormBuilder, private readonly identity: IdentityApiService, private readonly recruitment: RecruitmentApiService,
              private readonly route: ActivatedRoute, private readonly router: Router) {
    this.myId = (() => { try { const t = sessionStorage.getItem('smartrecruit.access_token'); return t ? JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).user_id ?? '' : ''; } catch { return ''; } })();
  }

  get tabs(): {id: AdminTab; label: string; count?: number}[] {
    return [{id: 'overview', label: 'Overview'}, {id: 'users', label: 'Users', count: this.users.length}, {id: 'recruiters', label: 'Recruiter review', count: this.pending.length},
            {id: 'businesses', label: 'Businesses', count: this.businesses.length}, {id: 'jobs', label: 'Job offers', count: this.jobs.length}];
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
  countRole(role: Role) { return this.users.filter(u => u.role === role).length; }
  stat(key: string) { return this.stats[key] ?? 0; }
  jobsFor(businessId: string) { return this.jobs.filter(j => j.businessId === businessId).length; }
  setTab(tab: AdminTab) { this.tab = tab; this.error = ''; this.message = ''; void this.router.navigate([], {queryParams: {tab}, replaceUrl: true}); }
  trackUser(_: number, user: UserView) { return user.id; }
  roleLabel(role: string) { return role === 'PLATFORM_ADMINISTRATOR' ? 'Administrator' : role.charAt(0) + role.slice(1).toLowerCase(); }
  statusLabel(status: string) { return status.charAt(0) + status.slice(1).toLowerCase(); }
  statusClass(status: string) { return status === 'ACTIVE' ? 'success' : status === 'PENDING' ? 'warning' : status === 'REJECTED' ? 'danger' : 'neutral'; }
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
    this.identity.status(user.id, status).subscribe({ next: updated => { Object.assign(user, updated); this.busyId = ''; this.flash(`${user.fullName} is now ${this.statusLabel(updated.status).toLowerCase()}.`); },
      error: error => { user.status = previous; this.error = apiError(error, 'Could not update this account.'); this.busyId = ''; } });
  }
  approve(user: UserView) {
    if (this.busyId) return;
    this.busyId = user.id; this.error = '';
    this.identity.approve(user.id).subscribe({ next: updated => { Object.assign(user, updated); this.busyId = ''; this.flash(`${user.fullName} can now use recruiter tools.`); }, error: error => { this.error = apiError(error, 'Could not approve this recruiter.'); this.busyId = ''; } });
  }
  reject(user: UserView) {
    if (this.busyId || !confirm(`Reject the recruiter request from ${user.fullName}?`)) return;
    this.busyId = user.id; this.error = '';
    this.identity.reject(user.id).subscribe({ next: updated => { Object.assign(user, updated); this.busyId = ''; this.flash('Recruiter request rejected.'); }, error: error => { this.error = apiError(error, 'Could not reject this recruiter.'); this.busyId = ''; } });
  }
  proof(user: UserView) {
    if (this.busyId) return;
    const popup = window.open('about:blank', '_blank');
    if (!popup) { this.error = 'Allow pop-ups to open the employment proof document.'; return; }
    popup.opener = null;
    this.busyId = user.id; this.error = '';
    this.identity.proof(user.id).subscribe({ next: result => { popup.location.href = result.url; this.busyId = ''; }, error: error => { popup.close(); this.error = apiError(error, 'Employment proof could not be opened.'); this.busyId = ''; } });
  }
  createBusiness() {
    if (this.form.invalid || this.busyId) { this.form.markAllAsTouched(); return; }
    this.busyId = 'business'; this.error = '';
    const value = this.form.getRawValue();
    this.recruitment.createBusiness({...value, name: value.name.trim()} as Partial<Business>).subscribe({ next: business => { this.busyId = ''; this.businesses = [business, ...this.businesses]; this.form.reset({ownerUserId:'',name:'',description:'',website:'',industry:'',address:'',city:'',country:'',status:'ACTIVE'}); this.flash('Business profile created.'); }, error: error => { this.error = apiError(error, 'Could not create the business profile.'); this.busyId = ''; } });
  }
  removeBusiness(business: Business) {
    if (this.busyId || !confirm(`Deactivate ${business.name}? Its recruiter will no longer be able to publish offers under it.`)) return;
    this.busyId = business.id; this.error = '';
    this.recruitment.deleteBusiness(business.id).subscribe({ next: () => { business.status = 'INACTIVE'; this.busyId = ''; this.flash(`${business.name} deactivated.`); }, error: error => { this.error = apiError(error, 'Could not deactivate this business.'); this.busyId = ''; } });
  }
  reactivateBusiness(business: Business) {
    if (this.busyId) return;
    this.busyId = business.id;
    this.recruitment.updateBusiness(business.id, {status: 'ACTIVE'}).subscribe({ next: updated => { Object.assign(business, updated); this.busyId = ''; this.flash(`${business.name} reactivated.`); }, error: error => { this.error = apiError(error, 'Could not reactivate this business.'); this.busyId = ''; } });
  }
  closeJob(job: Job) {
    if (this.busyId || !confirm(`Close “${job.title}”? It will disappear from public search.`)) return;
    this.busyId = job.id;
    this.recruitment.adminCloseJob(job.id).subscribe({ next: updated => { Object.assign(job, updated); this.busyId = ''; this.flash('Offer closed.'); }, error: error => { this.error = apiError(error, 'Could not close this offer.'); this.busyId = ''; } });
  }
  private flash(message: string) { this.message = message; this.error = ''; window.setTimeout(() => { if (this.message === message) this.message = ''; }, 5000); }
}
