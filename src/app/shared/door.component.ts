import {NgForOf} from '@angular/common';
import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

interface Point { x: number; y: number; }

/** Studs of a Sidi Bou Saïd door: an arch under the frame, a ring on each leaf, a row at the top and bottom. */
function studs(): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const angle = Math.PI + (Math.PI * i) / 12;
    points.push({x: 100 + 64 * Math.cos(angle), y: 104 + 64 * Math.sin(angle)});
  }
  for (const cx of [61, 139]) {
    points.push({x: cx, y: 184});
    for (let i = 0; i < 10; i++) {
      const angle = (2 * Math.PI * i) / 10;
      points.push({x: cx + 21 * Math.cos(angle), y: 184 + 21 * Math.sin(angle)});
    }
    for (const y of [126, 252]) for (let x = cx - 28; x <= cx + 28; x += 9.33) points.push({x, y});
  }
  return points.map(p => ({x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10}));
}

const STUDS = studs();
const BARS = [0, 1, 2, 3, 4, 5, 6].map(i => {
  const angle = Math.PI + (Math.PI * (i + 1)) / 8;
  return {x: Math.round((100 + 44 * Math.cos(angle)) * 10) / 10, y: Math.round((104 + 44 * Math.sin(angle)) * 10) / 10};
});

/** SmartRecruit's illustration: the arched blue door of Sidi Bou Saïd, with a saffron fanlight. Decorative only. */
@Component({
  selector: 'sr-door',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgForOf],
  template: `
    <svg class="door-art" [class.light]="light" viewBox="0 0 200 280" aria-hidden="true" focusable="false">
      <path class="frame" d="M4 280V100a96 96 0 0 1 192 0v180z" />
      <path class="leaf" d="M22 280V100a78 78 0 0 1 156 0v180z" />
      <path class="fan" d="M56 104a44 44 0 0 1 88 0z" />
      <line class="fan-bar" *ngFor="let b of bars" x1="100" y1="104" [attr.x2]="b.x" [attr.y2]="b.y" />
      <line class="seam" x1="100" y1="104" x2="100" y2="280" />
      <line class="seam" x1="22" y1="104" x2="178" y2="104" />
      <circle class="stud" *ngFor="let s of studs" [attr.cx]="s.x" [attr.cy]="s.y" r="2.6" />
      <circle class="ring" cx="88" cy="220" r="6" />
    </svg>`
})
export class DoorComponent {
  /** Blue door on a light background instead of a dark one. */
  @Input() light = false;
  readonly studs = STUDS;
  readonly bars = BARS;
}
