import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="not-found">
      <span class="not-found-code" aria-hidden="true">404</span>
      <h1>We couldn’t find that page.</h1>
      <p>The link may be outdated, or the page has moved. Here are a few places to continue.</p>
      <div class="actions">
        <a class="button primary" [routerLink]="auth.authenticated() ? auth.home() : '/jobs'">{{auth.authenticated() ? 'Go to my workspace' : 'Explore open roles'}}</a>
        <a class="button secondary" routerLink="/jobs">Browse jobs</a>
      </div>
    </main>
  `
})
export class NotFoundComponent { constructor(public readonly auth: AuthService) {} }
