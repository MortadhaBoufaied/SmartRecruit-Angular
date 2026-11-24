import {NgForOf} from '@angular/common';
import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

const STAGES = [
  {key: 'PENDING', label: 'Applied'},
  {key: 'REVIEWING', label: 'In review'},
  {key: 'INTERVIEW', label: 'Interview'},
  {key: 'HIRED', label: 'Hired'}
];

/** SmartRecruit's signature element: where an application stands in the hiring process. */
@Component({
  selector: 'sr-stage-track',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="track" [class.stopped]="stopped" [class.hired]="status === 'HIRED'" [attr.aria-label]="'Application stage: ' + current">
      <li *ngFor="let stage of stages; let i = index" [class.done]="i < index" [class.now]="i === index"
          [attr.aria-current]="i === index ? 'step' : null">
        <i aria-hidden="true"></i>{{ i === index && stopped ? stopLabel : stage.label }}
      </li>
    </ol>`,
  imports: [NgForOf]
})
export class StageTrackComponent {
  @Input({required: true}) status = 'PENDING';
  readonly stages = STAGES;
  /** Rejected or removed applications stop at the stage they reached (shown in red). */
  get stopped() { return this.status === 'REJECTED' || this.status === 'UNAVAILABLE'; }
  get stopLabel() { return this.status === 'REJECTED' ? 'Not selected' : 'Role removed'; }
  get index() {
    if (this.stopped) return 1;
    const i = STAGES.findIndex(stage => stage.key === this.status);
    return i < 0 ? 0 : i;
  }
  get current() { return this.stopped ? this.stopLabel : STAGES[this.index].label; }
}
