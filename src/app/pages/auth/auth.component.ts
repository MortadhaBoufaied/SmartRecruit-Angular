import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { RegisterRequest } from '../../models/api.models';
import { IconComponent } from '../../shared/icon.component';
import { StageTrackComponent } from '../../shared/stage-track.component';
import { HttpErrorResponse } from '@angular/common/http';
import { DoorComponent } from '../../shared/door.component';
import { PASSWORD_WORDS, passwordScore } from '../../shared/labels';

type AuthMode = 'login' | 'signup';
type SignupRole = 'CANDIDATE' | 'RECRUITER';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, IconComponent, StageTrackComponent, DoorComponent],
  template: `
    <div class="auth" [class.signup-mode]="mode === 'signup'">
      <section class="auth-side">
        <a class="brand" routerLink="/jobs" aria-label="SmartRecruit job board">
          <span class="brand-mark" aria-hidden="true">S<i></i></span><span class="brand-name">SmartRecruit</span>
        </a>

        <div class="stack" style="gap:18px" *ngIf="mode === 'login'">
          <h1>Pick up where you left off.</h1>
          <p>Your applications, interviews and messages are waiting, exactly where you left them.</p>
          <sr-stage-track status="INTERVIEW" />
        </div>

        <div class="stack" style="gap:18px" *ngIf="mode === 'signup'">
          <h1>{{ signupRole === 'RECRUITER' ? 'Hire with less back and forth.' : 'Your next role, one clear step at a time.' }}</h1>
          <ol class="how">
            <li *ngFor="let step of howItWorks">
              <span class="how-num" aria-hidden="true">{{ step.n }}</span>
              <span><strong>{{ step.title }}</strong><small>{{ step.text }}</small></span>
            </li>
          </ol>
        </div>

        <div class="auth-foot">
          <p>{{ mode === 'login' ? 'Hiring teams in Tunis, Sfax and Sousse post their open roles here.' : 'You can browse every open role without an account.' }}</p>
          <sr-door />
        </div>
      </section>

      <main class="auth-main" id="main" [class.signup-mode]="mode === 'signup'">
        <ng-container *ngIf="mode === 'login'; else signupView">
          <a routerLink="/jobs" class="row small" style="text-decoration:none"><sr-icon name="back" />Back to the job board</a>

          <div class="auth-switch" role="tablist" aria-label="Sign in or create an account">
            <button role="tab" type="button" aria-selected="true" (click)="setMode('login')">Sign in</button>
            <button role="tab" type="button" aria-selected="false" (click)="setMode('signup')">Create an account</button>
          </div>

          <div class="stack tight">
            <h2 style="font-size:1.6rem">Welcome back</h2>
            <p class="muted">Sign in with the email you registered with.</p>
          </div>
          <div class="alert notice" *ngIf="expired"><sr-icon name="clock" /><p>Your session ended. Sign in again to continue where you were.</p></div>
          <form class="form" [formGroup]="loginForm" (ngSubmit)="login()" novalidate>
            <label class="field"><span>Email</span>
              <input type="email" formControlName="email" autocomplete="email" [attr.aria-invalid]="showLoginEmailError" placeholder="you@example.com">
              <small class="err" *ngIf="showLoginEmailError">Enter a valid email address, like name&#64;example.com.</small>
            </label>
            <div class="field"><label class="label" for="login-password">Password</label>
              <div class="pw">
                <input id="login-password" [type]="showPassword ? 'text' : 'password'" formControlName="password" autocomplete="current-password">
                <button type="button" (click)="showPassword = !showPassword" [attr.aria-pressed]="showPassword" [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'"><sr-icon [name]="showPassword ? 'eye-off' : 'eye'" /></button>
              </div>
              <small class="err" *ngIf="loginForm.controls.password.touched && loginForm.controls.password.invalid">Enter your password.</small>
            </div>
            <div class="alert" role="alert" *ngIf="errorMessage" [ngClass]="errorTone">
              <sr-icon [name]="errorTone === 'notice' ? 'clock' : 'alert'" /><p>{{ errorMessage }}</p></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit" [disabled]="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
          </form>
          <p class="small">New to SmartRecruit? <button class="link-btn" type="button" (click)="setMode('signup')">Create an account</button>. It's free for candidates.</p>
        </ng-container>

        <ng-template #signupView>
          <div class="signup-content">
            <div class="signup-top">
              <a routerLink="/jobs" class="row small" style="text-decoration:none"><sr-icon name="back" />Back to the job board</a>

              <div class="auth-switch" role="tablist" aria-label="Sign in or create an account">
                <button role="tab" type="button" aria-selected="false" (click)="setMode('login')">Sign in</button>
                <button role="tab" type="button" aria-selected="true" (click)="setMode('signup')">Create an account</button>
              </div>

              <div class="stack tight">
                <h2>Create your account</h2>
                <p class="muted">Choose the account that fits you.</p>
              </div>
              <div class="role-cards" role="radiogroup" aria-label="Account type">
                <button type="button" class="role-card" role="radio" [attr.aria-checked]="signupRole === 'CANDIDATE'" (click)="selectRole('CANDIDATE')">
                  <span class="role-icon" aria-hidden="true"><sr-icon name="search" /></span>
                  <span><strong>Looking for work</strong><small>Apply to roles and track your progress.</small></span>
                </button>
                <button type="button" class="role-card" role="radio" [attr.aria-checked]="signupRole === 'RECRUITER'" (click)="selectRole('RECRUITER')">
                  <span class="role-icon" aria-hidden="true"><sr-icon name="briefcase" /></span>
                  <span><strong>I'm hiring</strong><small>Post openings and review applicants.</small></span>
                </button>
              </div>
            </div>

            <div class="alert success" role="status" *ngIf="successMessage"><sr-icon name="check" /><div class="stack tight"><p>{{ successMessage }}</p>
              <button class="btn btn-sm btn-primary" type="button" *ngIf="signupRole === 'CANDIDATE'" (click)="setMode('login')" style="justify-self:start;margin-left:0">Sign in now</button></div></div>

            <form class="form" [formGroup]="signupForm" (ngSubmit)="signup()" novalidate *ngIf="!successMessage">
            <label class="field"><span>Full name</span>
              <input type="text" formControlName="fullName" autocomplete="name" placeholder="As recruiters will see it">
              <small class="err" *ngIf="signupForm.controls.fullName.touched && signupForm.controls.fullName.invalid">Enter your full name.</small>
            </label>
            <label class="field"><span>{{ signupRole === 'RECRUITER' ? 'Work email' : 'Email' }}</span>
              <input type="email" formControlName="email" autocomplete="email" [placeholder]="signupRole === 'RECRUITER' ? 'you@company.tn' : 'you@example.com'">
              <small class="err" *ngIf="signupForm.controls.email.touched && signupForm.controls.email.invalid">Enter a valid email address.</small>
            </label>
            <div class="form-grid">
              <div class="field"><label class="label" for="signup-password">Password</label>
                <div class="pw">
                  <input id="signup-password" [type]="showPassword ? 'text' : 'password'" formControlName="password" autocomplete="new-password" aria-describedby="pw-hint pw-strength">
                  <button type="button" (click)="showPassword = !showPassword" [attr.aria-pressed]="showPassword" [attr.aria-label]="showPassword ? 'Hide passwords' : 'Show passwords'"><sr-icon [name]="showPassword ? 'eye-off' : 'eye'" /></button>
                </div>
              </div>
              <label class="field"><span>Repeat password</span>
                <input [type]="showPassword ? 'text' : 'password'" formControlName="confirmPassword" autocomplete="new-password">
              </label>
              <div class="full row" style="flex-wrap:nowrap;gap:10px" *ngIf="signupForm.controls.password.value">
                <div class="strength grow" [ngClass]="'s' + strength" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
                <small id="pw-strength" style="min-width:64px;text-align:right" aria-live="polite">{{ strengthWord }}</small>
              </div>
              <small class="hint full" id="pw-hint" *ngIf="!(signupForm.controls.password.touched && signupForm.controls.password.invalid) && !(signupForm.controls.confirmPassword.touched && passwordMismatch)">At least 12 characters. A short sentence is easy to remember and hard to guess.</small>
              <small class="err full" *ngIf="signupForm.controls.password.touched && signupForm.controls.password.invalid">Use 12 to 72 characters.</small>
              <small class="err full" *ngIf="signupForm.controls.confirmPassword.touched && passwordMismatch">The passwords don't match.</small>
            </div>
            <div class="field" *ngIf="signupRole === 'RECRUITER'">
              <span>Proof that you work for the company</span>
              <label class="dropzone" [class.over]="!!proof">
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="onProofSelected($event)" aria-describedby="proof-hint">
                <sr-icon [name]="proof ? 'check' : 'upload'" />
                <strong>{{ proof ? proof.name : 'Choose a file' }}</strong>
                <small id="proof-hint">A work contract, a staff badge or a letter from the company. PDF, JPG or PNG, up to 10 MB. Only administrators see it.</small>
              </label>
              <small class="err" *ngIf="proofError">{{ proofError }}</small>
            </div>
            <div class="alert error" role="alert" *ngIf="errorMessage"><sr-icon name="alert" /><p>{{ errorMessage }}</p></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit" [disabled]="busy">
              {{ busy ? 'Creating your account…' : signupRole === 'RECRUITER' ? 'Send my request' : 'Create my account' }}
            </button>
            <small class="muted" *ngIf="!signupReady && !busy && signupForm.dirty">{{ missing }}</small>
            </form>
            <p class="small">Already registered? <button class="link-btn" type="button" (click)="setMode('login')">Sign in</button></p>
          </div>
        </ng-template>
      </main>
    </div>
  `
})
export class AuthComponent implements OnInit {
  mode: AuthMode = 'login';
  signupRole: SignupRole = 'CANDIDATE';
  busy = false;
  errorMessage = '';
  successMessage = '';
  proof: File | null = null;
  proofError = '';
  showPassword = false;

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(320)]],
    password: ['', Validators.required]
  });
  readonly signupForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(320)]],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(72)]],
    confirmPassword: ['', Validators.required]
  });

  constructor(private readonly fb: FormBuilder, private readonly auth: AuthService, private readonly router: Router, private readonly route: ActivatedRoute) {}

  ngOnInit() {
    if (this.route.snapshot.queryParamMap.get('mode') === 'signup') this.mode = 'signup';
  }

  get strength() { return passwordScore(this.signupForm.controls.password.value); }
  get strengthWord() { return PASSWORD_WORDS[this.strength]; }
  get howItWorks() {
    return this.signupRole === 'RECRUITER' ? [
      {n: 1, title: 'Create your account', text: 'With your work email and a proof that you work for the company.'},
      {n: 2, title: 'An administrator checks it', text: 'You can sign in as soon as your request is approved.'},
      {n: 3, title: 'Post roles and hire', text: 'Review applicants, book interviews and follow your results.'}
    ] : [
      {n: 1, title: 'Create your account', text: 'Free, and ready to use right away.'},
      {n: 2, title: 'Add your CV', text: 'Stored privately and checked against open roles to find your matches.'},
      {n: 3, title: 'Apply and follow every step', text: 'From Applied to Hired, with a notification at each change.'}
    ];
  }

  /** What still blocks the sign-up button, in plain words. */
  get missing() {
    const c = this.signupForm.controls;
    if (c.fullName.invalid) return 'Add your full name to continue.';
    if (c.email.invalid) return 'Add a valid email address to continue.';
    if (c.password.invalid) return 'Choose a password of at least 12 characters.';
    if (c.confirmPassword.invalid || this.passwordMismatch) return 'Repeat the same password.';
    if (this.signupRole === 'RECRUITER' && !this.proof) return 'Add your proof of employment.';
    return '';
  }

  errorTone: 'error' | 'notice' = 'error';

  get expired() { return this.route.snapshot.queryParamMap.has('expired'); }
  get showLoginEmailError() { const control = this.loginForm.controls.email; return control.touched && control.invalid; }
  get passwordMismatch() { return !!this.signupForm.controls.confirmPassword.value && this.signupForm.controls.password.value !== this.signupForm.controls.confirmPassword.value; }
  get signupReady() { return this.signupForm.valid && !this.passwordMismatch && (this.signupRole === 'CANDIDATE' || !!this.proof); }

  setMode(mode: AuthMode) {
    this.mode = mode;
    this.errorTone = 'error';
    this.errorMessage = '';
    this.successMessage = '';
  }

  selectRole(role: SignupRole) {
    this.signupRole = role;
    this.proofError = '';
    this.errorMessage = '';
  }

  onProofSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.proofError = '';
    this.proof = null;
    if (!file) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.type) && !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
      this.proofError = 'Choose a PDF, JPG or PNG file.';
      input.value = '';
    } else if (file.size > 10 * 1024 * 1024) {
      this.proofError = 'The file must be 10 MB or smaller.';
      input.value = '';
    } else {
      this.proof = file;
    }
  }

  login() {
    this.errorMessage = '';
    if (this.loginForm.invalid || this.busy) { this.loginForm.markAllAsTouched(); return; }
    const value = this.loginForm.getRawValue();
    this.busy = true;
    this.auth.login(value.email.trim(), value.password).subscribe({
      next: () => {
        this.busy = false;
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('/login') ? returnUrl : this.auth.home());
      },
      error: error => { this.explainLoginError(error); this.busy = false; }
    });
  }

  /** Account states get their own explanation instead of a generic failure. */
  private explainLoginError(error: unknown) {
    const code = (error as HttpErrorResponse)?.error?.code as string | undefined;
    this.errorTone = code === 'ACCOUNT_PENDING' ? 'notice' : 'error';
    this.errorMessage =
      code === 'ACCOUNT_PENDING' ? 'Your recruiter account is waiting for an administrator to check your proof of employment. You can sign in as soon as it is approved.' :
      code === 'ACCOUNT_REJECTED' ? 'This recruiter request was not approved. If you think this is a mistake, contact the SmartRecruit team with a clearer proof of employment.' :
      code === 'ACCOUNT_INACTIVE' ? 'This account has been blocked. Contact the SmartRecruit team to have it reactivated.' :
      code === 'AUTHENTICATION_FAILED' || (error as HttpErrorResponse)?.status === 401 ? 'The email or the password is not right. Check both and try again.' :
      apiError(error, 'We could not sign you in. Check your details and try again.');
  }

  signup() {
    this.errorMessage = '';
    this.successMessage = '';
    if (!this.signupReady || this.busy) { this.signupForm.markAllAsTouched(); return; }
    const value = this.signupForm.getRawValue();
    const request: RegisterRequest = { email: value.email.trim(), password: value.password, confirmPassword: value.confirmPassword, fullName: value.fullName.trim() };
    this.busy = true;
    const isRecruiter = this.signupRole === 'RECRUITER';
    const request$ = isRecruiter
      ? this.auth.registerRecruiter(request, this.proof!)
      : this.auth.registerCandidate(request);
    request$.subscribe({
      next: () => {
        if (isRecruiter) {
          this.busy = false;
          this.successMessage = 'Request sent. An administrator will check your proof of employment; you can sign in as soon as it is approved.';
          this.signupForm.reset();
          this.proof = null;
          return;
        }

        this.auth.login(value.email.trim(), value.password).subscribe({
          next: () => {
            this.busy = false;
            const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
            void this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('/login') ? returnUrl : this.auth.home());
          },
          error: () => {
            this.busy = false;
            this.successMessage = 'Your account is ready. Please sign in with the email and password you just chose.';
            this.signupForm.reset();
            this.proof = null;
          }
        });
      },
      error: error => { this.errorMessage = apiError(error, 'We could not create your account. Please try again.'); this.busy = false; }
    });
  }
}
