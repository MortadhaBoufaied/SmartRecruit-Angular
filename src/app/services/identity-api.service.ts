import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {environment} from '../../environments/environment';
import {UserStatus, UserView} from '../models/api.models';

@Injectable({providedIn: 'root'})
export class IdentityApiService {
  private readonly api = environment.apiBaseUrl;
  constructor(private readonly http: HttpClient) {}

  users() { return this.http.get<UserView[]>(`${this.api}/admin/users`); }
  user(id: string) { return this.http.get<UserView>(`${this.api}/admin/users/${id}`); }
  /** Partial update: omitted fields keep their value. */
  update(id: string, value: Partial<UserView>) { return this.http.patch<UserView>(`${this.api}/admin/users/${id}`, value); }
  status(id: string, status: UserStatus) { return this.update(id, {status}); }
  approve(id: string) { return this.http.post<UserView>(`${this.api}/admin/recruiters/${id}/approve`, {}); }
  reject(id: string) { return this.http.post<UserView>(`${this.api}/admin/recruiters/${id}/reject`, {}); }
  /** The employment proof file itself (PDF or image). */
  proof(id: string) {
    return this.http.get(`${this.api}/admin/recruiters/${id}/employment-proof`, {responseType: 'blob', observe: 'response'});
  }
}
