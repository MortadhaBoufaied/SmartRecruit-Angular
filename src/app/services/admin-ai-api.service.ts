import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {environment} from '../../environments/environment';
import {AdminAiEvaluation, AdminAiEvaluationRequest} from '../models/api.models';

@Injectable({providedIn: 'root'})
export class AdminAiApiService {
  constructor(private readonly http: HttpClient) {}
  evaluate(body: AdminAiEvaluationRequest) {
    return this.http.post<AdminAiEvaluation>(`${environment.apiBaseUrl}/admin/ai/evaluate`, body);
  }
  evaluateUpload(file: File, jobDescription: string) {
    const body = new FormData();
    body.append('file', file);
    body.append('jobDescription', jobDescription);
    return this.http.post<AdminAiEvaluation>(`${environment.apiBaseUrl}/admin/ai/evaluate-upload`, body);
  }

  matchUpload(file: File, deep = false) {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<any>(`${environment.apiBaseUrl}/admin/ai/match-upload?deep=${deep}`, body);
  }
}
