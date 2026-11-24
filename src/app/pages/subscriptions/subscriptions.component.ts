import {CommonModule} from '@angular/common';
import {statusLabel, statusTone} from '../../shared/labels';
import {Component, OnInit} from '@angular/core';
import {FormBuilder, FormsModule, ReactiveFormsModule, Validators} from '@angular/forms';
import {apiError} from '../../core/api-error';
import {AuthService} from '../../core/auth.service';
import {Business, Invoice, Page, PlanRequest, Subscription, SubscriptionAudience, SubscriptionHistory, SubscriptionPlan, SubscriptionStatus, UserView} from '../../models/api.models';
import {IdentityApiService} from '../../services/identity-api.service';
import {RecruitmentApiService} from '../../services/recruitment-api.service';
import {SubscriptionApiService} from '../../services/subscription-api.service';
import {ConfirmService} from '../../shared/confirm.service';
import {TipComponent} from '../../shared/tip.component';

@Component({
  standalone: true,
  imports: [TipComponent, CommonModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>{{ isAdmin ? 'Plans' : 'Plan & billing' }}</h1>
          <p>{{ isAdmin ? 'The plans candidates and recruiters can choose, and every company subscription.' : 'Your current plan, other plans you can switch to, and your billing history.' }}</p></div>
      </div>
      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" type="button" (click)="error = ''">Dismiss</button></div>
      <div class="alert success" role="status" *ngIf="message"><p>{{ message }}</p></div>

      <!-- ============================== member -->
      <ng-container *ngIf="!isAdmin">
        <sr-tip key="plans" title="How plan changes work">
          <strong>Upgrades</strong> start right away. <strong>Switching to a cheaper plan</strong> happens at your next renewal, so you keep what you paid for.
          Cancelling keeps your access until the end of the period.
        </sr-tip>
        <section class="sheet" aria-labelledby="current-title">
          <div class="sheet-head"><h2 id="current-title">Current plan</h2><span class="status" [ngClass]="tone(current?.status)" *ngIf="current">{{ label(current.status) }}</span></div>
          <div class="sheet-body" *ngIf="loadingCurrent"><div class="skeleton line" style="width:50%"></div></div>
          <div class="sheet-body stack" *ngIf="!loadingCurrent && current as c">
            <div class="row" style="align-items:baseline;gap:14px">
              <span style="font-size:1.6rem;font-weight:800;letter-spacing:-.02em">{{ c.planName || c.planCode }}</span>
              <span class="muted" *ngIf="c.status !== 'CANCELLED' && c.status !== 'EXPIRED'">{{ c.autoRenew ? 'Renews' : 'Ends' }} on {{ c.endsAt | date:'d MMM y' }} · {{ daysRemaining }} days left</span>
              <span class="muted" *ngIf="c.status === 'CANCELLED'">Access until {{ c.endsAt | date:'d MMM y' }}</span>
            </div>
            <div class="alert notice" *ngIf="c.pendingPlanCode"><p>Your plan changes to <strong>{{ c.pendingPlanCode }}</strong> on {{ (c.changeEffectiveAt || c.endsAt) | date:'d MMM y' }}.</p></div>
            <div class="row">
              <button class="btn" type="button" (click)="renew()" [disabled]="saving" *ngIf="c.status !== 'ACTIVE' || !c.autoRenew">Renew now</button>
              <button class="btn btn-danger" type="button" (click)="cancel()" [disabled]="saving" *ngIf="c.status === 'ACTIVE' || c.status === 'TRIALING'">Cancel plan</button>
            </div>
          </div>
          <div class="sheet-body" *ngIf="!loadingCurrent && !current"><p class="muted">You don't have a plan yet. Choose one below.</p></div>
        </section>

        <div class="stack">
          <h2>{{ current ? 'Other plans' : 'Choose a plan' }}</h2>
          <div class="plans">
            <div class="skeleton block" *ngIf="loadingPlans"></div>
            <article class="plan" *ngFor="let plan of plansForAudience(audience)" [class.current]="plan.planCode === current?.planCode">
              <div class="row between"><h3>{{ plan.displayName }}</h3><span class="status ok" *ngIf="plan.planCode === current?.planCode">Your plan</span></div>
              <div class="price">{{ plan.price === 0 ? 'Free' : (plan.price | number:'1.0-2') + ' ' + plan.currency }}<small *ngIf="plan.price > 0"> / {{ periodLabel(plan.billingPeriodDays) }}</small></div>
              <p class="small" *ngIf="plan.description">{{ plan.description }}</p>
              <small *ngIf="plan.trialDays" style="color:var(--saffron-ink);font-weight:600">{{ plan.trialDays }}-day free trial</small>
              <ul *ngIf="plan.features.length"><li *ngFor="let f of plan.features">{{ f }}</li></ul>
              <button class="btn" type="button" [class.btn-primary]="!current || plan.price > currentPlanPrice" *ngIf="plan.planCode !== current?.planCode"
                      [disabled]="saving || plan.planCode === current?.pendingPlanCode" (click)="choosePlan(plan)">
                {{ !current ? 'Choose ' + plan.displayName : plan.price > currentPlanPrice ? 'Upgrade' : (plan.planCode === current?.pendingPlanCode ? 'Scheduled' : 'Switch at renewal') }}
              </button>
            </article>
          </div>
        </div>

        <div class="grid two" style="align-items:start">
          <section class="sheet" aria-labelledby="hist-title">
            <div class="sheet-head"><h2 id="hist-title">Plan history</h2></div>
            <div class="table-wrap" *ngIf="history?.content?.length; else noHistory">
              <table><thead><tr><th>Date</th><th>Change</th><th>Plan</th></tr></thead>
                <tbody><tr *ngFor="let h of history!.content"><td><small>{{ h.occurredAt | date:'d MMM y' }}</small></td><td>{{ label(h.action) }}</td><td>{{ h.toPlanCode || h.fromPlanCode }}</td></tr></tbody></table>
            </div>
            <ng-template #noHistory><div class="sheet-body"><p class="muted">{{ loadingBilling ? 'Loading…' : 'No changes yet.' }}</p></div></ng-template>
          </section>
          <section class="sheet" aria-labelledby="inv-title">
            <div class="sheet-head"><h2 id="inv-title">Invoices</h2></div>
            <div class="table-wrap" *ngIf="invoices?.content?.length; else noInvoices">
              <table><thead><tr><th>Date</th><th>Plan</th><th class="num">Amount</th><th>Status</th></tr></thead>
                <tbody><tr *ngFor="let i of invoices!.content"><td><small>{{ i.issuedAt | date:'d MMM y' }}</small></td><td>{{ i.planCode }}</td>
                  <td class="num">{{ i.amount | number:'1.2-2' }} {{ i.currency }}</td><td><span class="status" [ngClass]="tone(i.status)">{{ label(i.status) }}</span></td></tr></tbody></table>
            </div>
            <ng-template #noInvoices><div class="sheet-body"><p class="muted">{{ loadingBilling ? 'Loading…' : 'No invoices. Free plans and trials are not billed.' }}</p></div></ng-template>
          </section>
        </div>
      </ng-container>

      <!-- ============================== administrator -->
      <ng-container *ngIf="isAdmin">
        <section class="sheet" aria-labelledby="plans-title">
          <div class="sheet-head"><h2 id="plans-title">Plans</h2></div>
          <div class="table-wrap">
            <table><thead><tr><th>Plan</th><th>For</th><th class="num">Price</th><th>Period</th><th>Trial</th><th>Status</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let plan of plans" [style.background]="plan.id === editingPlanId ? 'var(--leaf-2)' : null">
                  <td><div class="cell-title">{{ plan.displayName }}</div><small>{{ plan.planCode }}</small></td>
                  <td>{{ plan.audience === 'RECRUITER' ? 'Recruiters' : 'Candidates' }}</td>
                  <td class="num">{{ plan.price | number:'1.0-2' }} {{ plan.currency }}</td>
                  <td>{{ periodLabel(plan.billingPeriodDays) }}</td>
                  <td>{{ plan.trialDays ? plan.trialDays + ' days' : 'None' }}</td>
                  <td><span class="status" [ngClass]="plan.active ? 'ok' : ''">{{ plan.active ? 'Offered' : 'Hidden' }}</span></td>
                  <td><button class="btn btn-sm" type="button" (click)="editPlan(plan)">Edit</button></td>
                </tr>
              </tbody></table>
          </div>
        </section>

        <section class="sheet" aria-labelledby="plan-form-title">
          <div class="sheet-head"><h2 id="plan-form-title">{{ editingPlanId ? 'Edit plan' : 'New plan' }}</h2></div>
          <form class="sheet-body form" [formGroup]="planForm" (ngSubmit)="createPlan()">
            <div class="form-grid">
              <label class="field"><span>Name</span><input formControlName="displayName" placeholder="e.g. Recruiter Pro"></label>
              <label class="field"><span>Code</span><input formControlName="planCode" placeholder="RECRUITER_PRO"><small class="hint">Used in billing records. Avoid changing it once in use.</small></label>
              <label class="field"><span>For</span><select formControlName="audience"><option value="CANDIDATE">Candidates</option><option value="RECRUITER">Recruiters</option></select></label>
              <label class="field"><span>Price</span><input type="number" min="0" step="0.01" formControlName="price"></label>
              <label class="field"><span>Currency</span><input formControlName="currency" maxlength="3"></label>
              <label class="field"><span>Billing period (days)</span><input type="number" min="1" max="366" formControlName="billingPeriodDays"></label>
              <label class="field"><span>Free trial (days)</span><input type="number" min="0" max="90" formControlName="trialDays"></label>
              <label class="check" style="align-self:end;min-height:42px"><input type="checkbox" formControlName="active">Offer this plan</label>
              <label class="field full"><span>Description</span><input formControlName="description"></label>
              <label class="field full"><span>Features</span><input formControlName="features" placeholder="Unlimited applications, CV checks, Priority support"><small class="hint">Separate features with commas.</small></label>
            </div>
            <div class="row end">
              <button class="btn" type="button" *ngIf="editingPlanId" (click)="cancelEdit()">Cancel</button>
              <button class="btn btn-primary" type="submit" [disabled]="saving || planForm.invalid">{{ editingPlanId ? 'Save plan' : 'Create plan' }}</button>
            </div>
          </form>
        </section>

        <section class="sheet" aria-labelledby="company-subs-title">
          <div class="sheet-head"><div><h2 id="company-subs-title">Company subscriptions</h2><p>Change a recruiter's plan, status or end date.</p></div></div>
          <div class="table-wrap" *ngIf="companySubscriptions?.content?.length; else noCompanySubs">
            <table><thead><tr><th>Company</th><th>Plan</th><th>Status</th><th>Ends</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let item of companySubscriptions!.content">
                  <td><div class="cell-title">{{ businessName(item.ownerId) }}</div><small>{{ ownerName(item.ownerId) }}</small></td>
                  <td><select [(ngModel)]="companyPlanSelection[item.id]" [ngModelOptions]="{standalone: true}" style="min-width:150px">
                    <option *ngFor="let p of plansForSubscription(item)" [value]="p.planCode">{{ p.displayName }}</option></select></td>
                  <td><select [(ngModel)]="companyStatusSelection[item.id]" [ngModelOptions]="{standalone: true}">
                    <option *ngFor="let s of ['TRIALING','ACTIVE','PAST_DUE','SUSPENDED','CANCELLED','EXPIRED']" [value]="s">{{ label(s) }}</option></select></td>
                  <td><input type="date" [(ngModel)]="companyEndDateSelection[item.id]" [ngModelOptions]="{standalone: true}"></td>
                  <td><button class="btn btn-sm" type="button" (click)="saveCompanySubscription(item)" [disabled]="saving">Save</button></td>
                </tr>
              </tbody></table>
          </div>
          <ng-template #noCompanySubs><div class="sheet-body"><p class="muted">{{ loadingCompany ? 'Loading…' : 'No recruiter subscriptions yet.' }}</p></div></ng-template>
        </section>
      </ng-container>
    </div>
  `
})
export class SubscriptionsComponent implements OnInit {
  readonly isAdmin: boolean;
  readonly audience: SubscriptionAudience;
  plans: SubscriptionPlan[] = [];
  editingPlanId: string | null = null;
  current: Subscription | null = null;
  companySubscriptions: Page<Subscription> | null = null;
  history: Page<SubscriptionHistory> | null = null;
  invoices: Page<Invoice> | null = null;
  users: UserView[] = [];
  businesses: Business[] = [];
  error = '';
  message = '';
  saving = false;
  loadingPlans = true;
  loadingCurrent = true;
  loadingBilling = false;
  loadingCompany = true;
  companyStatusSelection: Record<string,string> = {};
  companyPlanSelection: Record<string,string> = {};
  companyEndDateSelection: Record<string,string> = {};

  planForm = this.fb.nonNullable.group({
    planCode: ['', Validators.required], displayName: ['', Validators.required], description: [''],
    audience: ['CANDIDATE' as SubscriptionAudience, Validators.required], price: [0, [Validators.required, Validators.min(0)]],
    currency: ['TND', Validators.required], billingPeriodDays: [30, [Validators.required, Validators.min(1), Validators.max(366)]],
    trialDays: [0, [Validators.min(0), Validators.max(90)]], features: [''], active: [true]
  });

  constructor(private readonly confirmer: ConfirmService, private readonly fb: FormBuilder, auth: AuthService, private readonly api: SubscriptionApiService, private readonly identity: IdentityApiService, private readonly recruitment: RecruitmentApiService) {
    this.isAdmin = auth.hasRole('PLATFORM_ADMINISTRATOR');
    this.audience = auth.hasRole('RECRUITER') ? 'RECRUITER' : 'CANDIDATE';
  }

  ngOnInit() {
    if (this.isAdmin) {
      this.api.adminPlans().subscribe({next: value => {this.plans = value; this.loadingPlans = false;}, error: error => {this.fail(error); this.loadingPlans = false;}});
      this.loadCompanySubscriptions();
      this.identity.users().subscribe({next: value => this.users = value, error: () => this.users = []});
      this.recruitment.businesses().subscribe({next: value => this.businesses = value, error: () => this.businesses = []});
      return;
    }
    this.loadBilling();
    this.api.plans(this.audience).subscribe({next: value => {this.plans = value; this.loadingPlans = false;}, error: error => {this.fail(error); this.loadingPlans = false;}});
    this.api.current(this.audience).subscribe({
      next: value => { this.current = value; this.loadingCurrent = false; },
      error: error => { this.loadingCurrent = false; if (error.status === 404) { this.current = null; return; } this.fail(error); }
    });
  }

  get currentPlanPrice() { return this.plans.find(plan => plan.planCode === this.current?.planCode)?.price ?? 0; }
  get daysRemaining() { return this.current ? Math.max(0, Math.ceil((new Date(this.current.endsAt).getTime()-Date.now())/86400000)) : 0; }
  periodLabel(days: number) { return days === 30 ? 'month' : days === 365 ? 'year' : `${days} days`; }
  statusLabel(status?: string) { return (status || '').replaceAll('_',' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()); }
  statusClass(status: string) { return status === 'ACTIVE' || status === 'TRIALING' ? 'success' : status === 'PAST_DUE' ? 'warning' : status === 'SUSPENDED' || status === 'CANCELLED' ? 'danger' : 'neutral'; }
  plansForAudience(audience: SubscriptionAudience) { return this.plans.filter(plan => plan.audience === audience && plan.active); }
  plansForSubscription(item: Subscription) { return this.plans.filter(plan => plan.audience === item.audience && (plan.active || plan.planCode === item.planCode)); }
  ownerName(id: string) { const user = this.users.find(item => item.id === id); return user ? `${user.fullName} · ${user.email}` : `Recruiter ${id.slice(0,8)}`; }
  businessName(id: string) { return this.businesses.find(item => item.ownerUserId === id)?.name || 'Recruiter subscription'; }
  choosePlan(plan: SubscriptionPlan) {
    this.saving = true; this.error = ''; this.message = '';
    const request = !this.current
      ? this.api.subscribe(this.audience, plan.planCode)
      : this.api.changePlan(this.audience, plan.price > this.currentPlanPrice ? 'upgrade' : 'downgrade', plan.planCode);
    request.subscribe({next: value => { this.current = value; this.saving = false; this.message = value.pendingPlanCode ? 'Downgrade scheduled for the end of this period.' : 'Subscription updated.'; this.loadBilling(); }, error: error => { this.fail(error); this.saving = false; }});
  }
  renew() { this.perform(() => this.api.renew(this.audience), 'Subscription renewed.'); }
  async cancel() {
    if (!this.current || !(await this.confirmer.ask({title: 'Cancel this subscription?', message: 'Your billing history stays available.', confirm: 'Cancel subscription', cancel: 'Keep subscription', danger: true}))) return;
    this.perform(() => this.api.cancel(this.audience), 'Subscription cancelled.');
  }

  createPlan() {
    if (this.planForm.invalid) return;
    const value = this.planForm.getRawValue();
    const request: PlanRequest = {
      planCode: value.planCode.trim(), displayName: value.displayName.trim(), description: value.description || undefined,
      audience: value.audience, price: Number(value.price), currency: value.currency.toUpperCase(),
      billingPeriodDays: Number(value.billingPeriodDays), trialDays: Number(value.trialDays),
      active: value.active, features: value.features.split(',').map(item => item.trim()).filter(Boolean)
    };
    const wasEditing = !!this.editingPlanId;
    const operation = this.editingPlanId ? this.api.updatePlan(this.editingPlanId, request) : this.api.createPlan(request);
    this.saving = true; operation.subscribe({
      next: plan => {
        this.plans = wasEditing ? this.plans.map(item => item.id === plan.id ? plan : item) : [...this.plans, plan];
        this.cancelEdit(); this.saving = false; this.message = wasEditing ? 'Plan updated.' : 'Plan created.';
      },
      error: error => { this.fail(error); this.saving = false; }
    });
  }
  editPlan(plan: SubscriptionPlan) {
    this.editingPlanId = plan.id;
    this.planForm.patchValue({
      planCode: plan.planCode, displayName: plan.displayName, description: plan.description || '',
      audience: plan.audience, price: plan.price, currency: plan.currency,
      billingPeriodDays: plan.billingPeriodDays, trialDays: plan.trialDays,
      features: plan.features.join(', '), active: plan.active
    });
    this.message = ''; this.error = '';
  }
  cancelEdit() {
    this.editingPlanId = null;
    this.planForm.reset({planCode: '', displayName: '', description: '', audience: 'CANDIDATE', price: 0,
      currency: 'TND', billingPeriodDays: 30, trialDays: 0, features: '', active: true});
  }
  saveCompanySubscription(item: Subscription) {
    if (this.saving) return;
    const status = this.companyStatusSelection[item.id] as SubscriptionStatus;
    const planCode = this.companyPlanSelection[item.id];
    const endDate = this.companyEndDateSelection[item.id];
    const updates: {status?: SubscriptionStatus; planCode?: string; endsAt?: string} = {};
    if (status && status !== item.status) updates.status = status;
    if (planCode && planCode !== item.planCode) updates.planCode = planCode;
    const currentDate = item.endsAt ? new Date(item.endsAt).toISOString().slice(0,10) : '';
    if (endDate && endDate !== currentDate) updates.endsAt = new Date(`${endDate}T23:59:59`).toISOString();
    if (!Object.keys(updates).length) return;
    this.saving = true;
    this.api.updateCompanySubscription(item.id, updates).subscribe({next: updated => { if (this.companySubscriptions) this.companySubscriptions.content = this.companySubscriptions.content.map(value => value.id === item.id ? updated : value); this.companyStatusSelection[item.id] = updated.status; this.companyPlanSelection[item.id] = updated.planCode; this.companyEndDateSelection[item.id] = new Date(updated.endsAt).toISOString().slice(0,10); this.saving = false; this.message = 'Recruiter subscription updated.'; }, error: error => {this.fail(error); this.saving = false;}});
  }
  private loadCompanySubscriptions() { this.api.companySubscriptions().subscribe({next: value => {this.companySubscriptions = value; for (const item of value.content) { this.companyStatusSelection[item.id] = item.status; this.companyPlanSelection[item.id] = item.planCode; this.companyEndDateSelection[item.id] = new Date(item.endsAt).toISOString().slice(0,10); } this.loadingCompany = false;}, error: error => {this.fail(error); this.loadingCompany = false;}}); }
  private loadBilling() {
    this.loadingBilling = true;
    let done = 0; const finish = () => {done++; if (done === 2) this.loadingBilling = false;};
    this.api.history(this.audience).subscribe({next: value => {this.history = value; finish();}, error: () => {this.history = null; finish();}});
    this.api.invoices(this.audience).subscribe({next: value => {this.invoices = value; finish();}, error: () => {this.invoices = null; finish();}});
  }
  private perform(action: () => import('rxjs').Observable<Subscription>, success: string) {
    this.saving = true; this.error = ''; this.message = '';
    action().subscribe({next: value => { this.current = value; this.message = success; this.saving = false; this.loadBilling(); }, error: error => { this.fail(error); this.saving = false; }});
  }
  label(status?: string | null) { return statusLabel(status); }
  tone(status?: string | null) { return statusTone(status); }
  private fail(error: unknown) { this.error = apiError(error, 'Subscription request failed.'); }
}
