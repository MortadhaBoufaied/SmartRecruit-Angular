import {CommonModule} from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <main class="empty" style="min-height:100vh;align-content:center" id="main">
      <span class="brand-mark" aria-hidden="true" style="width:48px;height:48px;font-size:1.3rem">S<i></i></span>
      <h1 style="margin-top:10px">This page doesn't exist</h1>
      <p>The link may be old, or the page moved.</p>
      <div class="row" style="justify-content:center;margin-top:8px">
        <a class="btn btn-primary" [routerLink]="auth.authenticated() ? auth.home() : '/jobs'">{{ auth.authenticated() ? 'Go to my overview' : 'See open roles' }}</a>
        <a class="btn" routerLink="/jobs" *ngIf="auth.authenticated()">Job board</a>
      </div>
    </main>
  `
})
export class NotFoundComponent { constructor(public readonly auth: AuthService) {} }
