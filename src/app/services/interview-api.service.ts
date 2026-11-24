import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {environment} from '../../environments/environment';
import {Interview} from '../models/api.models';

/** Candidate, job and names are filled in by the backend from the application. */
export interface CreateInterviewPayload {
  applicationId: string;
  scheduledAt: string;
  /** optional: without it the interview takes place in SmartRecruit's video room */
  externalMeetingUrl?: string | null;
  durationMinutes?: number;
  notes?: string;
}

export interface UpdateInterviewPayload {
  scheduledAt: string;
  externalMeetingUrl?: string | null;
  durationMinutes?: number;
  notes?: string;
}

export interface RtcConfig { iceServers: RTCIceServer[]; opensMinutesBefore: number; closesMinutesAfter: number; }

@Injectable({providedIn: 'root'})
export class InterviewApiService {
  private readonly base = environment.apiBaseUrl;
  constructor(private readonly http: HttpClient) {}

  recruiter(): Observable<Interview[]> { return this.http.get<Interview[]>(`${this.base}/recruiter/interviews`); }
  candidate(): Observable<Interview[]> { return this.http.get<Interview[]>(`${this.base}/candidate/interviews`); }
  one(id: string, asRecruiter: boolean): Observable<Interview> {
    return this.http.get<Interview>(`${this.base}/${asRecruiter ? 'recruiter' : 'candidate'}/interviews/${id}`);
  }

  /** ICE servers and room opening hours for the in-platform video room. */
  rtcConfig(): Observable<RtcConfig> { return this.http.get<RtcConfig>(`${this.base}/interviews/rtc-config`); }

  create(payload: CreateInterviewPayload): Observable<Interview> {
    return this.http.post<Interview>(`${this.base}/recruiter/interviews`, payload);
  }

  update(id: string, payload: UpdateInterviewPayload): Observable<Interview> {
    return this.http.patch<Interview>(`${this.base}/recruiter/interviews/${id}`, payload);
  }

  // Status actions as separate endpoints on the backend.
  cancelByRecruiter(id: string): Observable<Interview> {
    return this.http.post<Interview>(`${this.base}/recruiter/interviews/${id}/cancel`, {});
  }
  cancelByCandidate(id: string): Observable<Interview> {
    return this.http.post<Interview>(`${this.base}/candidate/interviews/${id}/cancel`, {});
  }
  markDone(id: string): Observable<Interview> {
    return this.http.post<Interview>(`${this.base}/recruiter/interviews/${id}/done`, {});
  }


  // Candidate-driven reschedule workflow.
  requestDelay(id: string, proposedScheduledAt: string) {
    return this.http.post(`${this.base}/candidate/interviews/${id}/delay-request`, {proposedScheduledAt});
  }
  approveDelay(id: string) {
    return this.http.post<Interview>(`${this.base}/recruiter/interviews/${id}/delay-request/approve`, {});
  }
  rejectDelay(id: string) {
    return this.http.post(`${this.base}/recruiter/interviews/${id}/delay-request/reject`, {});
  }
}
