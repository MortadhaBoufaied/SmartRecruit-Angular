import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {map} from 'rxjs';
import {environment} from '../../environments/environment';
import {Application, ApplicationAiScore, ApplicationStatus, Business, BusinessRequest, Job, JobRequest, Page} from '../models/api.models';
import {rows} from '../shared/rows';

@Injectable({providedIn: 'root'})
export class RecruitmentApiService {
  private readonly api = environment.apiBaseUrl;
  constructor(private readonly http: HttpClient) {}

  // public job board
  jobs(query = '', location = '', contractType = '', page = 0, size = 12) {
    return this.http.get<Page<Job>>(`${this.api}/jobs`, {params: {query, location, contractType, page, size}})
      .pipe(map(result => ({...result, content: (result.content ?? []).map(job => ({...job, likedByMe: job.likedByMe ?? false}))})));
  }
  job(id: string) { return this.http.get<Job>(`${this.api}/jobs/${id}`).pipe(map(job => ({...job, likedByMe: job.likedByMe ?? false}))); }

  // recruiter
  recruiterBusinesses() { return this.http.get<Business[]>(`${this.api}/recruiter/businesses`); }
  createRecruiterBusiness(value: BusinessRequest) { return this.http.post<Business>(`${this.api}/recruiter/businesses`, value); }
  updateRecruiterBusiness(id: string, value: Partial<BusinessRequest>) {
    return this.http.patch<Business>(`${this.api}/recruiter/businesses/${id}`, value);
  }
  recruiterJobs() { return this.http.get<Job[] | Page<Job>>(`${this.api}/recruiter/jobs`, {params: {size: 200}}).pipe(rows()); }
  createJob(value: JobRequest) { return this.http.post<Job>(`${this.api}/recruiter/jobs`, value); }
  updateJob(id: string, value: Partial<JobRequest>) { return this.http.patch<Job>(`${this.api}/recruiter/jobs/${id}`, value); }
  uploadJobImage(id: string, file: File) { const form = new FormData(); form.append('file', file); return this.http.post<string>(`${this.api}/recruiter/jobs/${id}/image`, form); }
  deleteJobImage(id: string) { return this.http.delete<void>(`${this.api}/recruiter/jobs/${id}/image`); }
  toggleReaction(id: string) { return this.http.post<{liked: boolean; reactionCount: number}>(`${this.api}/jobs/${id}/reaction`, {}); }
  removeReaction(id: string) { return this.http.delete<{liked: boolean; reactionCount: number}>(`${this.api}/jobs/${id}/reaction`); }
  closeJob(id: string) { return this.http.post<Job>(`${this.api}/recruiter/jobs/${id}/close`, {}); }
  reopenJob(id: string) { return this.http.post<Job>(`${this.api}/recruiter/jobs/${id}/reopen`, {}); }
  deleteJob(id: string) { return this.http.delete<void>(`${this.api}/recruiter/jobs/${id}`); }
  /** The CV a candidate sent with one of the recruiter's applications (streamed, never a public link). */
  applicationCv(applicationId: string) {
    return this.http.get(`${this.api}/recruiter/applications/${applicationId}/cv`, {responseType: 'blob', observe: 'response'});
  }
  recruiterApplications() {
    return this.http.get<Application[] | Page<Application>>(`${this.api}/recruiter/applications`, {params: {size: 500}}).pipe(rows());
  }
  applicationAiScore(applicationId: string, jobId: string) {
    return this.http.get<ApplicationAiScore>(`${this.api}/recruiter/applications/${applicationId}/ai-score`, {params: {jobId}});
  }
  updateApplication(id: string, status: ApplicationStatus) {
    return this.http.patch<Application>(`${this.api}/recruiter/applications/${id}/status`, {status});
  }

  // candidate
  apply(jobId: string, candidateCvId: string, message = '') {
    return this.http.post<Application>(`${this.api}/applications`, {jobId, candidateCvId, message});
  }
  candidateApplications() {
    return this.http.get<Application[] | Page<Application>>(`${this.api}/candidate/applications`, {params: {size: 200}}).pipe(rows());
  }

  // administrator
  businesses() { return this.http.get<Business[]>(`${this.api}/admin/businesses`); }
  createBusiness(value: Partial<Business>) { return this.http.post<Business>(`${this.api}/admin/businesses`, value); }
  updateBusiness(id: string, value: Partial<Business>) { return this.http.patch<Business>(`${this.api}/admin/businesses/${id}`, value); }
  deactivateBusiness(id: string) { return this.http.delete<void>(`${this.api}/admin/businesses/${id}`); }
  adminJobs() { return this.http.get<Job[]>(`${this.api}/admin/jobs`); }
  adminCloseJob(id: string) { return this.http.post<Job>(`${this.api}/admin/jobs/${id}/close`, {}); }
  adminStats() { return this.http.get<Record<string, number>>(`${this.api}/admin/recruitment/stats`); }
}
