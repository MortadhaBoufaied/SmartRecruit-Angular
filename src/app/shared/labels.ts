/** Shared wording and status styling so every screen names things the same way. */

export type Tone = 'ok' | 'wait' | 'info' | 'plum' | 'bad' | '';

const STATUS: Record<string, [string, Tone]> = {
  // applications
  PENDING: ['Applied', 'wait'],
  REVIEWING: ['In review', 'info'],
  INTERVIEW: ['Interview stage', 'plum'],
  HIRED: ['Hired', 'ok'],
  REJECTED: ['Not selected', 'bad'],
  UNAVAILABLE: ['Role removed', ''],
  // jobs & businesses
  OPEN: ['Open', 'ok'],
  CLOSED: ['Closed', ''],
  DELETED: ['Deleted', ''],
  ACTIVE: ['Active', 'ok'],
  INACTIVE: ['Inactive', ''],
  // users
  APPROVED: ['Approved', 'ok'],
  // interviews
  SCHEDULED: ['Scheduled', 'wait'],
  DONE: ['Completed', 'ok'],
  CANCELLED: ['Cancelled', 'bad'],
  // subscriptions & invoices
  TRIALING: ['Trial', 'info'],
  PAST_DUE: ['Payment due', 'bad'],
  EXPIRED: ['Expired', ''],
  SUSPENDED: ['Suspended', 'bad'],
  PAID: ['Paid', 'ok'],
  FAILED: ['Failed', 'bad'],
  VOID: ['Void', '']
};

export function statusLabel(status?: string | null): string {
  if (!status) return 'Unknown';
  return STATUS[status]?.[0] ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');
}

export function statusTone(status?: string | null): Tone {
  return (status && STATUS[status]?.[1]) || '';
}

/** User account status reads differently for recruiters awaiting review. */
export function accountLabel(status?: string | null, role?: string | null): string {
  if (status === 'PENDING') return role === 'RECRUITER' ? 'Awaiting review' : 'Pending';
  if (status === 'REJECTED') return 'Rejected';
  if (status === 'INACTIVE') return 'Blocked';
  return statusLabel(status);
}

export const CONTRACT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance'];

export function roleLabel(role?: string | null): string {
  return role === 'PLATFORM_ADMINISTRATOR' ? 'Platform admin' : role === 'RECRUITER' ? 'Recruiter' : 'Candidate';
}

export function initials(name?: string | null): string {
  return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || '?';
}

/** Icon and tile colour for a notification, by its subject. */
const NOTE_ICONS: Record<string, string> = {
  APPLICATION_UPDATE: 'inbox', INTERVIEW_SCHEDULED: 'calendar', SUBSCRIPTION_UPDATE: 'card', RECRUITMENT_ALERT: 'briefcase', SYSTEM_ALERT: 'shield'
};
export function noteIcon(type?: string | null) { return NOTE_ICONS[type ?? ''] ?? 'bell'; }
export function noteTone(type?: string | null) { return ({inbox: 0, calendar: 4, card: 1, check: 2} as Record<string, number>)[noteIcon(type)] ?? 3; }

/** Stable colour (0–4) for a company or person, so the same name always gets the same tile. */
export function hue(name?: string | null): number {
  let h = 0;
  for (const c of (name || '').trim().toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 5;
}

/** Posted in the last three days. */
export function isNew(iso?: string | null): boolean {
  return !!iso && Date.now() - new Date(iso).getTime() < 3 * 86400000;
}

/** 0 (empty) to 4 (strong): length plus mix of letters, digits and symbols. */
export function passwordScore(value: string): number {
  if (!value) return 0;
  let variety = 0;
  if (/[a-z]/.test(value)) variety++;
  if (/[A-Z]/.test(value)) variety++;
  if (/\d/.test(value)) variety++;
  if (/[^A-Za-z0-9]/.test(value)) variety++;
  if (value.length < 12) return 1;
  if (variety <= 2) return value.length >= 16 ? 3 : 2;
  return variety === 3 && value.length < 16 ? 3 : 4;
}

export const PASSWORD_WORDS = ['', 'Too short', 'Fair', 'Good', 'Strong'];

/** "Today", "Tomorrow" or the weekday and date. */
export function dayLabel(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(date); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return date.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'short'});
}

/** "today", "yesterday", "3 days ago", "12 Nov" */
export function ago(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days <= 0) {
    const hours = Math.floor((Date.now() - date.getTime()) / 3600000);
    if (hours <= 0) return 'just now';
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  }
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
}

export function dateTime(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
}

export function dateOnly(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
}

export function money(amount?: number | null, currency = 'TND'): string {
  if (amount == null) return '';
  try {
    return new Intl.NumberFormat('en-GB', {style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0}).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

/** A calendar invitation (.ics) that Google Calendar, Outlook and Apple Calendar can import. */
export function icsFile(title: string, start: Date, end: Date, url: string, notes?: string | null): Blob {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const text = (v: string) => v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SmartRecruit//Interviews//EN', 'BEGIN:VEVENT',
    `UID:${stamp(start)}-${Math.random().toString(36).slice(2)}@smartrecruit`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${text(title)}`,
    `DESCRIPTION:${text((notes ? notes + '\n\n' : '') + 'Join in SmartRecruit: ' + url)}`, `URL:${url}`, `LOCATION:${text('SmartRecruit video room')}`,
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', `DESCRIPTION:${text(title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ];
  return new Blob([lines.join('\r\n')], {type: 'text/calendar;charset=utf-8'});
}

/** Saves a blob (PDF export, CV download) under a file name. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
