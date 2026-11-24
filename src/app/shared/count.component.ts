import {Component, Input} from '@angular/core';

/** Characters used under a text area, so long texts never fail on save. */
@Component({
  selector: 'sr-count',
  standalone: true,
  template: `<small class="counter" [class.near]="near" [class.over]="over" aria-live="polite">
    {{ over ? (length - max) + ' characters too long' : near ? (max - length) + ' characters left' : length + ' / ' + max }}</small>`
})
export class CountComponent {
  @Input() value: string | null | undefined = '';
  @Input() max = 2000;
  get length() { return this.value?.length ?? 0; }
  get near() { return !this.over && this.length >= this.max * 0.9; }
  get over() { return this.length > this.max; }
}
