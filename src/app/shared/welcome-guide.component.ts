import {NgFor, NgIf} from '@angular/common';
import {Component, ElementRef, HostListener, Input, ViewChild} from '@angular/core';
import {Router} from '@angular/router';
import {DoorComponent} from './door.component';
import {GuideService} from './guide.service';
import {IconComponent} from './icon.component';
import {StageTrackComponent} from './stage-track.component';

interface GuideStep {
  title: string;
  text: string;
  /** icon in an arch tile; 'door' shows the illustration, 'track' the hiring stages */
  art: string;
  tone: number;
  link?: string;
  params?: Record<string, string | number>;
  action?: string;
}

const CANDIDATE: GuideStep[] = [
  {art: 'door', tone: 0, title: 'Welcome to SmartRecruit', text: 'This short guide shows how to find a job here, from your CV to your first interview. It takes about a minute.'},
  {art: 'file', tone: 0, title: 'Add your CV', text: 'Upload your CV as a PDF or Word file. It is stored privately and never shown publicly; you can download or delete it anytime.', link: '/cvs', action: 'Upload a CV'},
  {art: 'spark', tone: 1, title: 'Check it against a job', text: 'The CV check gives you a score out of 100, the skills it found, what is missing, and the open roles that match you best.', link: '/cvs', action: 'Check my CV'},
  {art: 'search', tone: 3, title: 'Apply in a few clicks', text: 'Search by skill, city or contract. Open a role, pick your CV, add a short message if you like, and send.', link: '/jobs', action: 'Find jobs'},
  {art: 'track', tone: 0, title: 'Follow every step', text: 'Each application moves from Applied to In review, Interview and Hired. You get a notification each time it changes.', link: '/applications', action: 'My applications'},
  {art: 'calendar', tone: 4, title: 'Join your interviews', text: 'Recruiters book interviews with a meeting link. Join at the time shown, or ask for another time if it does not suit you.', link: '/interviews', action: 'My interviews'}
];

const RECRUITER: GuideStep[] = [
  {art: 'door', tone: 0, title: 'Welcome to SmartRecruit', text: 'This short guide shows how to hire here, from your company page to your first hire. It takes about a minute.'},
  {art: 'building', tone: 2, title: 'Describe your company', text: 'Candidates see your company name, city and description next to every role you post. Add it once.', link: '/recruiter', params: {view: 'company'}, action: 'Add my company'},
  {art: 'briefcase', tone: 0, title: 'Post a role', text: 'Write the title, city, contract type and description. The role goes live on the public job board right away. Close it when you have enough applicants.', link: '/recruiter', params: {new: 1}, action: 'Post a job'},
  {art: 'track', tone: 0, title: 'Move candidates through stages', text: 'In the pipeline, click a candidate to read their message and move them to In review, Interview, Hired or Not selected. They are notified automatically.', link: '/recruiter', params: {view: 'pipeline'}, action: 'Open the pipeline'},
  {art: 'calendar', tone: 4, title: 'Book interviews', text: 'From a candidate, book an interview with a Zoom, Meet, Teams or Webex link. If they ask for another time, you accept it or keep yours.', link: '/interviews', action: 'See interviews'},
  {art: 'chart', tone: 1, title: 'See what works', text: 'Analytics shows applications per role and where candidates are in your process. Download it as a PDF report.', link: '/analytics', action: 'Open analytics'}
];

const ADMIN: GuideStep[] = [
  {art: 'door', tone: 0, title: 'Welcome, administrator', text: 'You keep the platform safe and tidy. Here is where each task lives.'},
  {art: 'shield', tone: 1, title: 'Approve recruiters', text: 'Recruiters cannot sign in until you check their proof of employment and approve them. New requests appear on your overview.', link: '/admin', action: 'Review requests'},
  {art: 'users', tone: 0, title: 'Manage accounts and companies', text: 'Block or reactivate accounts, change roles, deactivate a company, or close a job post that breaks the rules.', link: '/admin'},
  {art: 'card', tone: 2, title: 'Set the plans', text: 'Create and edit the plans candidates and recruiters can subscribe to, and follow every company subscription.', link: '/subscriptions', action: 'Open plans'}
];

/** The first-time welcome guide. Opens once per account, and again from the Help button. */
@Component({
  selector: 'sr-welcome-guide',
  standalone: true,
  imports: [NgIf, NgFor, IconComponent, DoorComponent, StageTrackComponent],
  template: `
    <div class="dialog-backdrop" *ngIf="guide.open()" (click)="finish()">
      <section class="dialog guide" role="dialog" aria-modal="true" aria-labelledby="guide-title" aria-describedby="guide-text"
               (click)="$event.stopPropagation()" #panel tabindex="-1">
        <div class="guide-art" [attr.data-art]="current.art">
          <sr-door *ngIf="current.art === 'door'" />
          <div class="guide-track" *ngIf="current.art === 'track'"><sr-stage-track status="INTERVIEW" /></div>
          <span class="logo lg guide-icon" *ngIf="current.art !== 'door' && current.art !== 'track'" [attr.data-tone]="current.tone" aria-hidden="true">
            <sr-icon [name]="current.art" /></span>
        </div>
        <div class="sheet-pad stack" style="gap:10px">
          <small class="guide-count">Step {{ index + 1 }} of {{ steps.length }}</small>
          <h2 id="guide-title">{{ current.title }}</h2>
          <p id="guide-text">{{ current.text }}</p>
          <button class="link-btn" type="button" *ngIf="current.link && current.action" (click)="go(current)" style="justify-self:start">
            {{ current.action }} now</button>
        </div>
        <div class="guide-foot">
          <div class="guide-dots" aria-hidden="true"><i *ngFor="let s of steps; let i = index" [class.on]="i === index" [class.done]="i < index"></i></div>
          <span class="grow"></span>
          <button class="btn btn-quiet btn-sm" type="button" *ngIf="!last" (click)="finish()">Skip guide</button>
          <button class="btn btn-sm" type="button" *ngIf="index > 0" (click)="move(-1)">Back</button>
          <button class="btn btn-primary btn-sm" type="button" id="guide-next" (click)="last ? finish() : move(1)">{{ last ? 'Start using SmartRecruit' : 'Next' }}</button>
        </div>
      </section>
    </div>`
})
export class WelcomeGuideComponent {
  @Input() role = 'CANDIDATE';
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;

  constructor(public readonly guide: GuideService, private readonly router: Router) {}

  get steps() { return this.role === 'PLATFORM_ADMINISTRATOR' ? ADMIN : this.role === 'RECRUITER' ? RECRUITER : CANDIDATE; }
  get index() { return Math.min(this.guide.step(), this.steps.length - 1); }
  get current() { return this.steps[this.index]; }
  get last() { return this.index === this.steps.length - 1; }

  move(delta: number) {
    this.guide.step.set(Math.max(0, Math.min(this.steps.length - 1, this.index + delta)));
    setTimeout(() => document.getElementById('guide-next')?.focus());
  }

  go(step: GuideStep) {
    this.finish();
    void this.router.navigate([step.link], {queryParams: step.params ?? {}});
  }

  finish() { this.guide.close(); }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    if (!this.guide.open()) return;
    if (event.key === 'Escape') { event.preventDefault(); this.finish(); }
    else if (event.key === 'ArrowRight' && !this.last) this.move(1);
    else if (event.key === 'ArrowLeft' && this.index > 0) this.move(-1);
  }
}
