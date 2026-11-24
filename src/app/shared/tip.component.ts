import {NgIf} from '@angular/common';
import {Component, Input} from '@angular/core';
import {GuideService} from './guide.service';
import {IconComponent} from './icon.component';

/** A short, dismissible explanation at the top of a screen. Once closed it stays closed for this account. */
@Component({
  selector: 'sr-tip',
  standalone: true,
  imports: [NgIf, IconComponent],
  template: `
    <aside class="tip" *ngIf="!guide.tipHidden(key)" [attr.aria-label]="title">
      <span class="tip-mark" aria-hidden="true"><sr-icon name="bulb" /></span>
      <div class="grow stack tight">
        <strong>{{ title }}</strong>
        <div class="tip-body"><ng-content /></div>
      </div>
      <button type="button" class="btn btn-quiet btn-sm" (click)="guide.hideTip(key)">Got it</button>
    </aside>`
})
export class TipComponent {
  @Input({required: true}) key = '';
  @Input({required: true}) title = '';
  constructor(public readonly guide: GuideService) {}
}
