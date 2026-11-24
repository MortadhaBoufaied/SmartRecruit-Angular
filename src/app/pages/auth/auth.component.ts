import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { RegisterRequest } from '../../models/api.models';
import { IconComponent } from '../../shared/icon.component';
import { StageTrackComponent } from '../../shared/stage-track.component';
import { DoorComponent } from '../../shared/door.component';
import { PASSWORD_WORDS, passwordScore } from '../../shared/labels';

type AuthMode = 'login' | 'signup';
type SignupRole = 'CANDIDATE' | 'RECRUITER';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, IconComponent, StageTrackComponent, DoorComponent],
  template: `
    <div class="auth">
      <section class="auth-side">
        <a class="brand" routerLink="/jobs" aria-label="SmartRecruit job board">
          <span class="brand-mark" aria-hidden="true">S<i></i></span><span class="brand-name">SmartRecruit</span>
        </a>
        <div class="stack" style="gap:20px">
          <h1>{{ mode === 'login' ? 'Pick up where you left off.' : 'Your next role, one clear step at a time.' }}</h1>
          <p>Apply with your CV, see exactly where each application stands, and get your interview details in one place.</p>
          <sr-stage-track status="INTERVIEW" />
        </div>
        <div class="auth-foot">
          <p>Hiring teams in Tunis, Sfax and Sousse post their open roles here.</p>
          <sr-door />
        </div>
      </section>

      <main class="auth-main" id="main">
        <a routerLink="/jobs" class="row small" style="text-decoration:none"><sr-icon name="back" />Back to the job board</a>

        <ng-container *ngIf="mode === 'login'; else signupView">
          <div class="stack tight">
            <h2 style="font-size:1.6rem">Sign in</h2>
            <p class="muted">Use the email you registered with.</p>
          </div>
          <div class="alert notice" *ngIf="expired"><p>Your session ended. Sign in again to continue.</p></div>
          <form class="form" [formGroup]="loginForm" (ngSubmit)="login()" novalidate>
            <label class="field"><span>Email</span>
              <input type="email" formControlName="email" autocomplete="email" [attr.aria-invalid]="showLoginEmailError">
              <small class="err" *ngIf="showLoginEmailError">Enter a valid email address.</small>
            </label>
            <div class="field"><label class="label" for="login-password">Password</label>
              <div class="pw">
                <input id="login-password" [type]="showPassword ? 'text' : 'password'" formControlName="password" autocomplete="current-password">
                <button type="button" (click)="showPassword = !showPassword" [attr.aria-pressed]="showPassword" [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'"><sr-icon [name]="showPassword ? 'eye-off' : 'eye'" /></button>
              </div>
              <small class="err" *ngIf="loginForm.controls.password.touched && loginForm.controls.password.invalid">Enter your password.</small>
            </div>
            <div class="alert error" role="alert" *ngIf="errorMessage"><p>{{ errorMessage }}</p></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit" [disabled]="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
          </form>
          <p class="small">New to SmartRecruit? <button class="link-btn" type="button" (click)="setMode('signup')">Create an account</button></p>
        </ng-container>

        <ng-template #signupView>
          <div class="stack tight">
            <h2 style="font-size:1.6rem">Create your account</h2>
            <p class="muted">You can browse jobs without an account. You need one to apply or to post roles.</p>
          </div>
          <div class="segmented" role="group" aria-label="Account type">
            <button type="button" [attr.aria-pressed]="signupRole === 'CANDIDATE'" (click)="selectRole('CANDIDATE')">I'm looking for work</button>
            <button type="button" [attr.aria-pressed]="signupRole === 'RECRUITER'" (click)="selectRole('RECRUITER')">I'm hiring</button>
          </div>
          <div class="alert success" role="status" *ngIf="successMessage"><p>{{ successMessage }}</p>
            <button class="btn btn-sm" type="button" *ngIf="signupRole === 'CANDIDATE'" (click)="setMode('login')">Sign in</button></div>
          <form class="form" [formGroup]="signupForm" (ngSubmit)="signup()" novalidate *ngIf="!successMessage">
            <label class="field"><span>Full name</span>
              <input type="text" formControlName="fullName" autocomplete="name">
              <small class="err" *ngIf="signupForm.controls.fullName.touched && signupForm.controls.fullName.invalid">Enter your full name.</small>
            </label>
            <label class="field"><span>{{ signupRole === 'RECRUITER' ? 'Work email' : 'Email' }}</span>
              <input type="email" formControlName="email" autocomplete="email">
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
              <small class="hint full" id="pw-hint" *ngIf="!(signupForm.controls.password.touched && signupForm.controls.password.invalid) && !(signupForm.controls.confirmPassword.touched && passwordMismatch)">At least 12 characters.</small>
              <small class="err full" *ngIf="signupForm.controls.password.touched && signupForm.controls.password.invalid">Use 12 to 72 characters.</small>
              <small class="err full" *ngIf="signupForm.controls.confirmPassword.touched && passwordMismatch">The passwords don't match.</small>
            </div>
            <div class="field" *ngIf="signupRole === 'RECRUITER'">
              <span>Proof of employment</span>
              <label class="dropzone" [class.over]="!!proof">
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="onProofSelected($event)" aria-describedby="proof-hint">
                <sr-icon name="upload" />
                <strong>{{ proof ? proof.name : 'Choose a file' }}</strong>
                <small id="proof-hint">A work contract, badge or company letter. PDF, JPG or PNG up to 10 MB. An administrator checks it before your account opens.</small>
              </label>
              <small class="err" *ngIf="proofError">{{ proofError }}</small>
            </div>
            <div class="alert error" role="alert" *ngIf="errorMessage"><p>{{ errorMessage }}</p></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit" [disabled]="busy || !signupReady">
              {{ busy ? 'Creating your account…' : signupRole === 'RECRUITER' ? 'Send for review' : 'Create account' }}
            </button>
          </form>
          <p class="small">Already registered? <button class="link-btn" type="button" (click)="setMode('login')">Sign in</button></p>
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
  get expired() { return this.route.snapshot.queryParamMap.has('expired'); }
  get showLoginEmailError() { const control = this.loginForm.controls.email; return control.touched && control.invalid; }
  get passwordMismatch() { return !!this.signupForm.controls.confirmPassword.value && this.signupForm.controls.password.value !== this.signupForm.controls.confirmPassword.value; }
  get signupReady() { return this.signupForm.valid && !this.passwordMismatch && (this.signupRole === 'CANDIDATE' || !!this.proof); }

  setMode(mode: AuthMode) {
    this.mode = mode;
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
      error: error => { this.errorMessage = apiError(error, 'We could not sign you in. Check your details and try again.'); this.busy = false; }
    });
  }

  signup() {
    this.errorMessage = '';
    if (!this.signupReady || this.busy) { this.signupForm.markAllAsTouched(); return; }
    const value = this.signupForm.getRawValue();
    const request: RegisterRequest = { email: value.email.trim(), password: value.password, confirmPassword: value.confirmPassword, fullName: value.fullName.trim() };
    this.busy = true;
    const request$ = this.signupRole === 'RECRUITER'
      ? this.auth.registerRecruiter(request, this.proof!)
      : this.auth.registerCandidate(request);
    request$.subscribe({
      next: () => {
        this.busy = false;
        this.successMessage = this.signupRole === 'RECRUITER'
          ? 'Thanks. An administrator will review your proof of employment; you can sign in once your account is approved.'
          : 'Your account is ready. Sign in to upload your CV and start applying.';
        this.signupForm.reset();
        this.proof = null;
      },
      error: error => { this.errorMessage = apiError(error, 'We could not create your account. Please try again.'); this.busy = false; }
    });
  }
}
