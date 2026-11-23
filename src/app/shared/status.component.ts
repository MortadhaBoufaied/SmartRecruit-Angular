import {ChangeDetectionStrategy, Component, Input} from '@angular/core';
import {statusLabel, statusTone} from './labels';

@Component({
  selector: 'sr-status',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="status" [class]="'status ' + tone">{{label || text}}</span>`
})
export class StatusComponent {
  @Input({required: true}) value: string | null | undefined = '';
  /** Overrides the default wording */
  @Input() label = '';
  get text() { return statusLabel(this.value); }
  get tone() { return statusTone(this.value); }
}
