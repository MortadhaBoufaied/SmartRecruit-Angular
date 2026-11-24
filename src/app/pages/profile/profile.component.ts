import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {AuthService} from '../../core/auth.service';
import {UserView} from '../../models/api.models';
import {dateOnly, hue, initials, roleLabel} from '../../shared/labels';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>Profile</h1><p>Your contact details. Recruiters see your name and email when you apply.</p></div></div>
      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p></div>
      <div class="sheet" *ngIf="loading"><div class="sheet-pad stack"><div class="skeleton line" style="width:40%"></div><div class="skeleton block"></div></div></div>

      <section class="sheet" *ngIf="!loading && user">
        <div class="sheet-head">
          <div class="row"><span class="avatar lg" aria-hidden="true" [attr.data-tone]="hue(user.fullName)">{{ initials(user.fullName) }}</span>
            <div><h2>{{ user.fullName }}</h2><small>{{ roleLabel(user.role) }} · {{ user.email }}{{ user.createdAt ? ' · member since ' + dateOnly(user.createdAt) : '' }}</small></div></div>
        </div>
        <div class="completeness" [class.done]="completeness.percent === 100">
          <div class="row between"><strong>{{ completeness.percent === 100 ? 'Your profile is complete' : 'Profile ' + completeness.percent + '% complete' }}</strong>
            <small *ngIf="completeness.missing.length">Add your {{ completeness.missing.join(', ') }}</small></div>
          <div class="fit-bar" role="progressbar" aria-label="Profile completeness" [attr.aria-valuenow]="completeness.percent" aria-valuemin="0" aria-valuemax="100">
            <b [style.width.%]="completeness.percent"></b></div>
          <small *ngIf="completeness.percent < 100 && user.role === 'CANDIDATE'">Recruiters can reach you faster with a phone number and your city.</small>
        </div>
        <form class="sheet-body form" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="form-grid">
            <label class="field full"><span>Full name</span><input formControlName="fullName" autocomplete="name">
              <small class="err" *ngIf="form.controls.fullName.touched && form.controls.fullName.invalid">Enter your full name.</small></label>
            <label class="field"><span>Email</span><input [value]="user.email" disabled><small class="hint">Contact support to change your email.</small></label>
            <label class="field"><span>Phone</span><input formControlName="phone" autocomplete="tel" placeholder="+216 …"></label>
            <label class="field full"><span>Address</span><input formControlName="address" autocomplete="street-address"></label>
            <label class="field"><span>City</span><input formControlName="city" autocomplete="address-level2"></label>
            <label class="field"><span>Governorate or state</span><input formControlName="state" autocomplete="address-level1"></label>
            <label class="field"><span>Postal code</span><input formControlName="postalCode" autocomplete="postal-code"></label>
            <label class="field"><span>Country</span><input formControlName="country" autocomplete="country-name"></label>
          </div>
          <div class="row end">
            <button class="btn" type="button" (click)="reset()" [disabled]="form.pristine || saving">Discard changes</button>
            <button class="btn btn-primary" type="submit" [disabled]="form.pristine || saving">{{ saving ? 'Saving…' : 'Save profile' }}</button>
          </div>
        </form>
      </section>
    </div>
  `
})
export class ProfileComponent implements OnInit {
  readonly initials = initials;
  readonly hue = hue; readonly roleLabel = roleLabel; readonly dateOnly = dateOnly;
  user: UserView | null = null;
  loading = true;
  saving = false;
  error = '';
  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]], phone: ['', Validators.maxLength(32)], address: ['', Validators.maxLength(255)],
    city: ['', Validators.maxLength(100)], country: ['', Validators.maxLength(100)], state: ['', Validators.maxLength(100)], postalCode: ['', Validators.maxLength(32)]
  });

  /** What is filled in right now, including unsaved edits. */
  get completeness() {
    const v = this.form.getRawValue();
    const fields: [string, string][] = [['full name', v.fullName], ['phone', v.phone], ['address', v.address], ['city', v.city], ['country', v.country]];
    const missing = fields.filter(([, value]) => !value.trim()).map(([label]) => label);
    return {percent: Math.round(((fields.length - missing.length) / fields.length) * 100), missing};
  }

  constructor(private readonly fb: FormBuilder, private readonly auth: AuthService, private readonly toast: ApiStatusService) {}

  ngOnInit() {
    this.auth.me().subscribe({
      next: user => { this.user = user; this.reset(); this.loading = false; },
      error: error => { this.error = apiError(error, 'Your profile could not be loaded.'); this.loading = false; }
    });
  }

  reset() {
    const u = this.user;
    if (u) this.form.reset({fullName: u.fullName || '', phone: u.phone || '', address: u.address || '', city: u.city || '', country: u.country || '', state: u.state || '', postalCode: u.postalCode || ''});
  }

  save() {
    if (this.form.invalid || this.saving) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const value = this.form.getRawValue();
    this.auth.update({...value, fullName: value.fullName.trim()}).subscribe({
      next: user => { this.user = user; this.reset(); this.saving = false; this.toast.show('Profile saved.'); },
      error: error => { this.error = apiError(error, 'Your profile could not be saved.'); this.saving = false; }
    });
  }
}
