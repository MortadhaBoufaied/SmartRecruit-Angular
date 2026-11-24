import {CommonModule} from '@angular/common';
import {Component, HostListener, OnInit} from '@angular/core';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {filter} from 'rxjs';
import {AuthService} from '../core/auth.service';
import {NotificationApiService} from '../services/notification-api.service';
import {IconComponent} from '../shared/icon.component';
import {GuideService} from '../shared/guide.service';
import {WelcomeGuideComponent} from '../shared/welcome-guide.component';
import {BellComponent} from '../shared/bell.component';
import {UnreadService} from '../services/unread.service';
import {hue, initials, roleLabel} from '../shared/labels';

interface NavItem { label: string; link: string; icon: string; exact?: boolean; badge?: boolean; short?: string; }

@Component({
  selector: 'sr-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, IconComponent, WelcomeGuideComponent, BellComponent],
  template: `
    <a class="skip-link" href="#main">Skip to content</a>

    <!-- visitors: public header only -->
    <ng-container *ngIf="!auth.authenticated(); else workspace">
      <header class="public-bar" [class.scrolled]="scrolled">
        <a class="brand" routerLink="/jobs" aria-label="SmartRecruit job board">
          <span class="brand-mark" aria-hidden="true">S<i></i></span><span class="brand-name">SmartRecruit</span>
        </a>
        <span class="spacer"></span>
        <a class="btn btn-on-dark" routerLink="/login" style="border-color:transparent">Sign in</a>
        <a class="btn btn-sun" routerLink="/login" [queryParams]="{mode: 'signup'}">Create account</a>
      </header>
      <main id="main" tabindex="-1"><router-outlet /></main>
    </ng-container>

    <ng-template #workspace>
      <div class="app" [class.nav-open]="navOpen" (keydown.escape)="navOpen = false">
        <aside class="sidebar" id="sidebar" aria-label="Main navigation">
          <a class="brand" [routerLink]="auth.home()" (click)="navOpen = false">
            <span class="brand-mark" aria-hidden="true">S<i></i></span><span class="brand-name">SmartRecruit</span>
          </a>
          <nav class="nav-group" *ngFor="let group of groups; trackBy: trackTitle" [attr.aria-label]="group.title">
            <div class="nav-title">{{ group.title }}</div>
            <a class="nav-link" *ngFor="let item of group.items; trackBy: trackLink" [routerLink]="item.link" routerLinkActive="active"
               [routerLinkActiveOptions]="{exact: !!item.exact}" (click)="navOpen = false">
              <sr-icon [name]="item.icon" />{{ item.label }}
              <span class="nav-count" *ngIf="item.badge && unreadCount.count()" [attr.aria-label]="unreadCount.count() + ' unread'">{{ unreadCount.count() > 99 ? '99+' : unreadCount.count() }}</span>
            </a>
          </nav>
          <div class="sidebar-foot">
            <a class="who" routerLink="/profile" (click)="navOpen = false">
              <span class="avatar" aria-hidden="true" [attr.data-tone]="tone">{{ initials }}</span>
              <span class="who-copy"><strong>{{ auth.user()?.fullName || 'Your account' }}</strong><small>{{ role }}</small></span>
            </a>
            <button class="btn btn-quiet btn-sm" type="button" (click)="logout()" style="justify-content:flex-start">
              <sr-icon name="logout" />Sign out
            </button>
          </div>
        </aside>

        <div class="main">
          <header class="topbar">
            <button class="btn btn-quiet icon-btn menu-toggle" type="button" aria-controls="sidebar"
                    [attr.aria-expanded]="navOpen" aria-label="Open navigation" (click)="navOpen = !navOpen">
              <sr-icon name="menu" />
            </button>
            <a class="brand topbar-brand" [routerLink]="auth.home()" aria-label="SmartRecruit home">
              <span class="brand-mark" aria-hidden="true">S<i></i></span><span class="brand-name">SmartRecruit</span>
            </a>
            <span class="spacer"></span>
            <button class="btn btn-quiet btn-sm" type="button" (click)="guide.show()" title="How SmartRecruit works"><sr-icon name="help" /><span class="lbl">Guide</span></button>
            <a class="btn btn-quiet btn-sm" *ngIf="!isAdmin" routerLink="/jobs" aria-label="Job board"><sr-icon name="search" /><span class="lbl">Job board</span></a>
            <sr-bell />
          </header>
          <main class="content" id="main" tabindex="-1"><router-outlet /></main>
        </div>

        <!-- phones: the main places one tap away, the rest behind More -->
        <nav class="tabbar" aria-label="Quick navigation">
          <a *ngFor="let item of tabs; trackBy: trackLink" [routerLink]="item.link" routerLinkActive="active"
             [routerLinkActiveOptions]="{exact: !!item.exact}"><sr-icon [name]="item.icon" /><span>{{ item.short || item.label }}</span></a>
          <button type="button" (click)="navOpen = true" aria-controls="sidebar" [attr.aria-expanded]="navOpen">
            <sr-icon name="menu" /><span>More</span><i class="tab-dot" *ngIf="unreadCount.count()" aria-label="Unread notifications"></i></button>
        </nav>
      </div>
      <sr-welcome-guide [role]="primaryRole" />
    </ng-template>
  `
})
export class ShellComponent implements OnInit {
  unread = 0;
  private lastPath = '';
  navOpen = false;
  scrolled = false;

  @HostListener('window:scroll')
  onScroll() { this.scrolled = window.scrollY > 8; }

  constructor(public auth: AuthService, private readonly router: Router, private readonly notifications: NotificationApiService,
              public readonly guide: GuideService, public readonly unreadCount: UnreadService) {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(event => {
      this.refreshUnread();
      // a new page (not just new filters in the address bar): move screen-reader focus to its content
      const path = (event as NavigationEnd).urlAfterRedirects.split('?')[0];
      if (this.lastPath && path !== this.lastPath) setTimeout(() => document.getElementById('main')?.focus({preventScroll: true}));
      this.lastPath = path;
    });
  }

  ngOnInit() {
    if (this.auth.authenticated()) {
      const user = this.auth.user();
      if (user) this.guide.maybeShowFirstTime(user.id || user.email);
      else this.auth.me().subscribe({next: me => this.guide.maybeShowFirstTime(me.id || me.email), error: () => undefined});
    }
    this.refreshUnread();
  }

  get primaryRole() { return this.isAdmin ? 'PLATFORM_ADMINISTRATOR' : this.auth.hasRole('RECRUITER') ? 'RECRUITER' : 'CANDIDATE'; }

  get isAdmin() { return this.auth.hasRole('PLATFORM_ADMINISTRATOR'); }
  get role() { return roleLabel(this.auth.user()?.role || this.auth.roles()[0]); }
  get initials() { return initials(this.auth.user()?.fullName || 'S R'); }
  get tone() { return hue(this.auth.user()?.fullName); }

  private groupsKey = '';
  private groupsCache: {title: string; items: NavItem[]}[] = [];

  /** Cached per role: a fresh array on every change detection would re-create the links in an endless loop. */
  get groups(): {title: string; items: NavItem[]}[] {
    const key = this.isAdmin ? 'admin' : this.auth.hasRole('RECRUITER') ? 'recruiter' : 'candidate';
    if (key !== this.groupsKey) { this.groupsKey = key; this.groupsCache = this.buildGroups(); }
    return this.groupsCache;
  }

  private buildGroups(): {title: string; items: NavItem[]}[] {
    const account: NavItem[] = [
      {label: 'Notifications', link: '/notifications', icon: 'bell', badge: true},
      {label: 'Profile', link: '/profile', icon: 'user'}
    ];
    if (this.isAdmin) {
      return [
        {title: 'Administration', items: [
          {label: 'Overview', link: '/admin', icon: 'shield', exact: true},
          {label: 'Plans', link: '/subscriptions', icon: 'card'},
          {label: 'Public job board', link: '/jobs', icon: 'search', short: 'Jobs'}
        ]},
        {title: 'Account', items: account}
      ];
    }
    if (this.auth.hasRole('RECRUITER')) {
      return [
        {title: 'Hiring', items: [
          {label: 'Overview', link: '/dashboard', icon: 'home', exact: true},
          {label: 'Jobs & candidates', link: '/recruiter', icon: 'briefcase', short: 'Hiring'},
          {label: 'Interviews', link: '/interviews', icon: 'calendar'},
          {label: 'Analytics', link: '/analytics', icon: 'chart'}
        ]},
        {title: 'Account', items: [{label: 'Plan & billing', link: '/subscriptions', icon: 'card'}, ...account]}
      ];
    }
    return [
      {title: 'Job search', items: [
        {label: 'Overview', link: '/dashboard', icon: 'home', exact: true},
        {label: 'Find jobs', link: '/jobs', icon: 'search', short: 'Jobs'},
        {label: 'My applications', link: '/applications', icon: 'inbox', short: 'Applied'},
        {label: 'Interviews', link: '/interviews', icon: 'calendar'},
        {label: 'CVs', link: '/cvs', icon: 'file'}
      ]},
      {title: 'Account', items: [{label: 'Plan & billing', link: '/subscriptions', icon: 'card'}, ...account]}
    ];
  }

  get tabs() { return this.groups[0].items.slice(0, 4); }

  trackTitle(_: number, g: {title: string}) { return g.title; }
  trackLink(_: number, i: NavItem) { return i.link; }

  refreshUnread() {
    if (!this.auth.authenticated()) { this.unreadCount.set(0); return; }
    this.unreadCount.refresh();
  }

  logout() {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
