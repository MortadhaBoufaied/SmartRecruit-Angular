import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {filter} from 'rxjs';
import {NotificationApiService} from '../services/notification-api.service';
import {AuthService} from '../core/auth.service';

@Component({
  selector: 'sr-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="app" [class.no-sidebar]="!auth.authenticated()">
      <a class="skip-link" href="#main-content">Skip to main content</a>
      <aside *ngIf="auth.authenticated()" aria-label="Main navigation">
        <a class="brand" [routerLink]="isAdmin ? '/admin' : '/dashboard'" aria-label="SmartRecruit workspace home">
          <i class="brand-mark" aria-hidden="true">SR</i>
          <span class="brand-copy"><span class="brand-name">SmartRecruit</span><small class="brand-caption">Hiring, made clearer</small></span>
        </a>

        <ng-container *ngIf="!isAdmin">
          <div class="sidebar-label">Workspace</div>
          <nav aria-label="Workspace">
            <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}"><span class="nav-icon" aria-hidden="true">⌂</span>Overview</a>
            <a routerLink="/jobs" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">⌕</span>Find opportunities</a>
            <ng-container *ngIf="auth.hasRole('CANDIDATE')">
              <a routerLink="/cvs" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">✦</span>CV Studio</a>
              <a routerLink="/applications" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">▤</span>My applications</a>
            </ng-container>
            <ng-container *ngIf="auth.hasRole('RECRUITER')">
              <a routerLink="/recruiter" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">▦</span>Recruiter workspace</a>
              <a routerLink="/analytics" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">↗</span>Analytics</a>
            </ng-container>
            <a routerLink="/interviews" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">◷</span>Interviews</a>
          </nav>
        </ng-container>

        <ng-container *ngIf="isAdmin">
          <div class="sidebar-label">Administration</div>
          <nav aria-label="Administration">
            <a routerLink="/admin" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}"><span class="nav-icon" aria-hidden="true">⌂</span>Admin console</a>
            <a routerLink="/subscriptions" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">◇</span>Plans & subscriptions</a>
            <a routerLink="/jobs" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">⌕</span>Public job board</a>
          </nav>
        </ng-container>

        <div class="sidebar-label">Account</div>
        <nav aria-label="Account">
          <a *ngIf="!isAdmin" routerLink="/subscriptions" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">◇</span>Plans & billing</a>
          <a routerLink="/notifications" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">◉</span>Notifications<span class="nav-badge" *ngIf="unread">{{unread > 99 ? '99+' : unread}}</span></a>
          <a routerLink="/profile" routerLinkActive="active"><span class="nav-icon" aria-hidden="true">○</span>Profile</a>
        </nav>

        <div class="sidebar-bottom">
          <div class="sidebar-user">
            <span class="avatar" aria-hidden="true">{{initials}}</span>
            <span class="sidebar-user-copy"><strong>{{auth.user()?.fullName || 'SmartRecruit user'}}</strong><small>{{roleLabel}}</small></span>
          </div>
          <button class="signout" type="button" (click)="logout()"><span aria-hidden="true">↪</span> Sign out</button>
        </div>
      </aside>

      <main id="main-content" [class.no-sidebar]="!auth.authenticated()">
        <header *ngIf="auth.authenticated()">
          <div class="topbar-left"><strong>{{isAdmin ? 'Platform administration' : 'Your workspace'}}</strong><small>{{isAdmin ? 'Users, recruiters, businesses and plans.' : 'Everything you need for your next hiring step.'}}</small></div>
          <div class="topbar-actions">
            <a class="button secondary" *ngIf="!isAdmin" routerLink="/jobs"><span aria-hidden="true">⌕</span> Browse jobs</a>
            <a class="bell" routerLink="/notifications" [attr.aria-label]="unread ? unread + ' unread notifications' : 'Notifications'" title="Notifications"><span aria-hidden="true">◉</span><b *ngIf="unread">{{unread > 99 ? '99+' : unread}}</b></a>
            <a class="role-pill" routerLink="/profile" title="Your profile">{{roleLabel}}</a>
          </div>
        </header>
        <section class="content" [class.no-sidebar]="!auth.authenticated()"><router-outlet /></section>
      </main>
    </div>
  `
})
export class ShellComponent implements OnInit {
  unread = 0;
  constructor(public auth: AuthService, private readonly router: Router, private readonly notifications: NotificationApiService) {
    // refresh the unread badge on every page change (cheap count query)
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.refreshUnread());
  }

  refreshUnread() {
    if (!this.auth.authenticated()) { this.unread = 0; return; }
    this.notifications.unreadCount().subscribe({next: r => this.unread = r.unread, error: () => undefined});
  }

  ngOnInit() {
    // Load the profile only for signed-in visitors; the public job board must work without an account.
    if (this.auth.authenticated() && !this.auth.user()) this.auth.me().subscribe({error: () => undefined});
    this.refreshUnread();
  }

  get isAdmin() { return this.auth.hasRole('PLATFORM_ADMINISTRATOR'); }

  get roleLabel() {
    const role = this.auth.user()?.role || this.auth.roles()[0];
    return role === 'PLATFORM_ADMINISTRATOR' ? 'Platform admin' : role === 'RECRUITER' ? 'Recruiter' : 'Candidate';
  }

  get initials() {
    return (this.auth.user()?.fullName || 'SR').split(/\s+/).filter(Boolean).slice(0, 2).map(name => name[0].toUpperCase()).join('');
  }

  logout() {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
