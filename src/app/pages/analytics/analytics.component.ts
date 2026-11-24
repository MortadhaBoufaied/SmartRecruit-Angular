import {CommonModule} from '@angular/common';
import {Component, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {AnalyticsOverview, OfferMetric} from '../../models/api.models';
import {AnalyticsApiService} from '../../services/analytics-api.service';
import {IconComponent} from '../../shared/icon.component';
import {ago, saveBlob, statusLabel} from '../../shared/labels';
import {StatusComponent} from '../../shared/status.component';
import {TipComponent} from '../../shared/tip.component';

const FUNNEL = ['PENDING', 'REVIEWING', 'INTERVIEW', 'HIRED', 'REJECTED'];

@Component({
  standalone: true,
  imports: [TipComponent, CommonModule, RouterLink, IconComponent, StatusComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>Analytics</h1><p>How your roles perform and where candidates are in your hiring process.</p></div>
        <button class="btn btn-primary" type="button" (click)="exportPdf()" [disabled]="exporting || !overview"><sr-icon name="download" />{{ exporting ? 'Preparing…' : 'Download PDF report' }}</button>
      </div>
      <sr-tip key="analytics" title="Where these figures come from">
        They update on their own as candidates apply and as you move them through stages, usually within a few seconds. The PDF report contains the same figures, ready to share.
      </sr-tip>
      <div class="alert error" role="alert" *ngIf="error"><p>{{ error }}</p><button class="btn btn-sm" (click)="load()">Try again</button></div>
      <div class="figures" *ngIf="loading"><div class="figure" *ngFor="let s of [1,2,3,4,5]"><div class="skeleton line" style="height:26px;width:50%"></div></div></div>

      <ng-container *ngIf="!loading && overview as o">
        <div class="figures">
          <div class="figure"><b>{{ o.publishedJobs }}</b><span>Open roles</span></div>
          <div class="figure"><b>{{ o.applications }}</b><span>Applications</span></div>
          <div class="figure"><b>{{ o.interviews }}</b><span>Interviews</span></div>
          <div class="figure"><b>{{ o.hires }}</b><span>Hires</span></div>
          <div class="figure"><b>{{ rate(o) }}</b><span>Applications that led to a hire</span></div>
        </div>

        <div class="grid two" style="align-items:start">
          <section class="sheet" aria-labelledby="funnel-title">
            <div class="sheet-head"><div><h2 id="funnel-title">Hiring stages</h2><p>Where your applications are right now.</p></div></div>
            <div class="sheet-body bars" *ngIf="o.applications; else noData">
              <div class="bar-row" *ngFor="let s of funnel">
                <span>{{ label(s) }}</span>
                <div class="bar" role="img" [attr.aria-label]="label(s) + ': ' + count(o, s)"><b [style.width.%]="share(o, s)" [style.background]="stageColor(s)"></b></div>
                <span class="num">{{ count(o, s) }}</span>
              </div>
            </div>
          </section>

          <section class="sheet" aria-labelledby="roles-title">
            <div class="sheet-head"><div><h2 id="roles-title">Applications per role</h2><p>Your roles with the most interest first.</p></div></div>
            <div class="table-wrap" *ngIf="offers.length; else noData">
              <table><thead><tr><th>Role</th><th>Status</th><th class="num">Applicants</th><th>Last activity</th></tr></thead>
                <tbody><tr *ngFor="let offer of sortedOffers">
                  <td class="cell-title"><a routerLink="/recruiter" [queryParams]="{job: offer.jobId}" style="color:inherit">{{ offer.title }}</a></td>
                  <td><sr-status [value]="offer.status === 'PUBLISHED' ? 'OPEN' : offer.status" /></td>
                  <td class="num">{{ offer.applications }}</td>
                  <td><small>{{ ago(offer.lastActivityAt) }}</small></td></tr></tbody></table>
            </div>
          </section>
        </div>
        <small>Updated {{ ago(o.generatedAt) }}. Figures follow events as they happen, so a change can take a few seconds to appear.</small>
      </ng-container>

      <ng-template #noData><div class="sheet-body"><p class="muted">No data yet. Figures appear as candidates apply to your roles.</p></div></ng-template>
    </div>
  `
})
export class AnalyticsComponent implements OnInit {
  readonly funnel = FUNNEL;
  readonly ago = ago;
  overview: AnalyticsOverview | null = null;
  offers: OfferMetric[] = [];
  loading = true;
  exporting = false;
  error = '';

  constructor(private readonly api: AnalyticsApiService, private readonly toast: ApiStatusService) {}

  ngOnInit() { this.load(); }

  get sortedOffers() { return [...this.offers].filter(o => o.status !== 'DELETED').sort((a, b) => b.applications - a.applications); }
  stageColor(status: string) { return ({PENDING: 'var(--sun)', REVIEWING: 'var(--sea)', INTERVIEW: 'var(--plum)', HIRED: 'var(--ok)', REJECTED: 'var(--line-strong)'} as Record<string, string>)[status] ?? 'var(--sea)'; }
  label(status: string) { return statusLabel(status); }
  count(o: AnalyticsOverview, status: string) { return o.applicationsByStatus?.[status] ?? 0; }
  share(o: AnalyticsOverview, status: string) { const max = Math.max(1, ...FUNNEL.map(s => this.count(o, s))); return this.count(o, status) / max * 100; }
  rate(o: AnalyticsOverview) { return o.applications ? `${Math.round(o.hires / o.applications * 100)}%` : '–'; }

  load() {
    this.loading = true; this.error = '';
    this.api.overview().subscribe({
      next: value => { this.overview = value; this.loading = false; },
      error: error => { this.error = apiError(error, 'Analytics could not be loaded.'); this.loading = false; }
    });
    this.api.offers().subscribe({next: value => this.offers = value, error: () => this.offers = []});
  }

  exportPdf() {
    this.exporting = true;
    this.api.exportPdf().subscribe({
      next: file => { saveBlob(file, `smartrecruit-report-${new Date().toISOString().slice(0, 10)}.pdf`); this.exporting = false; this.toast.show('Report downloaded.'); },
      error: error => { this.error = apiError(error, 'The report could not be created.'); this.exporting = false; }
    });
  }
}
