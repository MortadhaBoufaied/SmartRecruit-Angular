import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

/** Stroke icons drawn for SmartRecruit (24px grid, inherit currentColor). */
const PATHS: Record<string, string> = {
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5',
  search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  inbox: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2h4l1-2h5',
  briefcase: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  chart: 'M5 20V10M12 20V4M19 20v-7',
  calendar: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6',
  building: 'M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18',
  pin: 'M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  video: 'M3 7h12v10H3zM15 10l6-3v10l-6-3',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7',
  x: 'M6 6l12 12M18 6L6 18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  spark: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  back: 'M15 5l-7 7 7 7',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'eye-off': 'M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  alert: 'M12 4l9 16H3zM12 10v4M12 17.5v.5',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5M12 16.8v.4',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.4-1.5 1.1-2A6 6 0 0 0 12 3z',
  filter2: 'M4 6h16M7 12h10M10 18h4',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',
  'mic-off': 'M3 3l18 18M9 9v3a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.2 5.6M19 11a7 7 0 0 1-.6 2.8M12 18v3M9 21h6',
  'video-off': 'M3 3l18 18M15 10l6-3v10l-2.5-1.3M14 14.5V17H3V7h4M10.5 7H15v3',
  screen: 'M3 4h18v12H3zM8 20h8M12 16v4M9 10l3-3 3 3M12 7v6',
  chat: 'M4 5h16v11H9l-5 4z',
  'phone-off': 'M3 3l18 18M8.6 13.4C6.9 11.9 5.6 10 4.8 8 4.6 7.3 4.8 6.6 5.3 6.1l1.6-1.6a1 1 0 0 1 1.5.1l1.7 2.3c.3.4.2 1-.1 1.3l-1 1M13.6 15.4l1-1c.3-.3.9-.4 1.3-.1l2.3 1.7a1 1 0 0 1 .1 1.5l-1.6 1.6c-.5.5-1.2.7-1.9.5a15 15 0 0 1-3.4-1.6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  refresh:'M20 11a8 8 0 0 0-14-5L4 8M4 4v4h4M4 13a8 8 0 0 0 14 5l2-2M20 20v-4h-4',
  like:'M7 10v10H4V10h3zM7 19h9.5a2 2 0 0 0 1.9-1.4l1.5-5A2 2 0 0 0 18 10h-4l.6-3.1A2.4 2.4 0 0 0 12.2 4L7 10',
  more:'M5 12h.01M12 12h.01M19 12h.01'
};

@Component({
  selector: 'sr-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path [attr.d]="d"/></svg>`,
  styles: [':host{display:inline-flex;line-height:0} svg{width:var(--icon-size,18px);height:var(--icon-size,18px);stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}']
})
export class IconComponent {
  @Input({required: true}) name = 'home';
  get d() { return PATHS[this.name] ?? PATHS['home']; }
}
