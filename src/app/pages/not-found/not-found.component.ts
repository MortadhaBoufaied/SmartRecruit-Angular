import {CommonModule} from '@angular/common';
import {Component} from '@angular/core';
import {RouterLink} from '@angular/router';
import {AuthService} from '../../core/auth.service';
import {DoorComponent} from '../../shared/door.component';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, DoorComponent],
  template: `
    <main class="empty" style="min-height:100vh;align-content:center" id="main">
      <sr-door [light]="true" style="width:120px;margin-bottom:6px" />
      <h1 style="margin-top:10px">This door doesn't lead anywhere</h1>
      <p>The link may be old, or the page moved. Everything else is one click away.</p>
      <div class="row" style="justify-content:center;margin-top:8px">
        <a class="btn btn-primary" [routerLink]="auth.authenticated() ? auth.home() : '/jobs'">{{ auth.authenticated() ? 'Go to my overview' : 'See open roles' }}</a>
        <a class="btn" routerLink="/jobs" *ngIf="auth.authenticated()">Job board</a>
      </div>
    </main>
  `
})
export class NotFoundComponent { constructor(public readonly auth: AuthService) {} }
