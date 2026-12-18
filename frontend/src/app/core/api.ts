import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  ActivityItem, AdminDashboard, AiDraft, Attachment, Comment, ManagedUser, MyDashboard, Paged, Priority, RequestDetail,
  RequestListItem, RequestQuery, RequestStatus, Role, SaveSubCategory, SubCategory, UserLookup
} from './models';

function toParams(obj: object): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== '' && v !== false) p = p.set(k, String(v));
  }
  return p;
}

@Injectable({ providedIn: 'root' })
export class RequestsApi {
  private http = inject(HttpClient);

  list(scope: 'my' | 'assigned' | 'approvals' | 'accessible', q: RequestQuery) {
    const path = scope === 'accessible' ? '/api/requests' : `/api/requests/${scope}`;
    return this.http.get<Paged<RequestListItem>>(path, { params: toParams(q) });
  }
  get(id: string) { return this.http.get<RequestDetail>(`/api/requests/${id}`); }
  create(form: FormData) { return this.http.post<RequestDetail>('/api/requests', form); }
  changeStatus(id: string, status: RequestStatus, reason?: string) {
    return this.http.patch<RequestDetail>(`/api/requests/${id}/status`, { status, reason });
  }
  reopen(id: string, reason: string) { return this.http.post<RequestDetail>(`/api/requests/${id}/reopen`, { reason }); }
  changePriority(id: string, priority: Priority, reason: string) {
    return this.http.patch<RequestDetail>(`/api/requests/${id}/priority`, { priority, reason });
  }
  assign(id: string, assigneeId: string, reason?: string, force = false) {
    return this.http.put<RequestDetail>(`/api/requests/${id}/assignee`, { assigneeId, reason, force });
  }
  decide(id: string, approve: boolean, reason?: string) {
    return this.http.post<RequestDetail>(`/api/requests/${id}/approval`, { approve, reason });
  }
  comment(id: string, content: string, isInternal: boolean) {
    return this.http.post<Comment>(`/api/requests/${id}/comments`, { content, isInternal });
  }
  upload(id: string, file: File, isOutput: boolean) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('isOutput', String(isOutput));
    return this.http.post<Attachment>(`/api/requests/${id}/attachments`, fd);
  }
  download(id: string, attachmentId: string) {
    return this.http.get(`/api/requests/${id}/attachments/${attachmentId}`, { responseType: 'blob' });
  }
  aiDraft(id: string) { return this.http.post<AiDraft>(`/api/requests/${id}/ai/letter-draft`, {}); }
}

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private http = inject(HttpClient);

  subCategories(includeInactive = false) {
    return this.http.get<SubCategory[]>('/api/subcategories', { params: toParams({ includeInactive }) });
  }
  createSubCategory(dto: SaveSubCategory) { return this.http.post<SubCategory>('/api/subcategories', dto); }
  updateSubCategory(id: string, dto: SaveSubCategory) { return this.http.put<SubCategory>(`/api/subcategories/${id}`, dto); }
  setSubCategoryActive(id: string, active: boolean) {
    return this.http.patch<SubCategory>(`/api/subcategories/${id}/${active ? 'activate' : 'deactivate'}`, {});
  }

  users(q: { search?: string; role?: string; isActive?: boolean; page?: number; pageSize?: number }) {
    return this.http.get<Paged<ManagedUser>>('/api/users', { params: toParams(q) });
  }
  assignees() { return this.http.get<UserLookup[]>('/api/users/assignees'); }
  createUser(dto: { fullName: string; email: string; password: string; role: Role; department?: string; reportingManagerId?: string | null; isAvailable: boolean }) {
    return this.http.post<ManagedUser>('/api/users', dto);
  }
  updateUser(id: string, dto: { fullName: string; role: Role; department?: string; reportingManagerId?: string | null; isActive: boolean; isAvailable: boolean; newPassword?: string }) {
    return this.http.put<ManagedUser>(`/api/users/${id}`, dto);
  }
  unlock(id: string) { return this.http.patch<ManagedUser>(`/api/users/${id}/unlock`, {}); }
  setAvailability(id: string, isAvailable: boolean) { return this.http.patch<ManagedUser>(`/api/users/${id}/availability`, { isAvailable }); }
  setUserSubCategories(id: string, subCategoryIds: string[]) { return this.http.put<ManagedUser>(`/api/users/${id}/subcategories`, { subCategoryIds }); }

  dashboard() { return this.http.get<AdminDashboard>('/api/dashboard/admin'); }
  myDashboard() { return this.http.get<MyDashboard>('/api/dashboard/me'); }
  activity(take = 40) { return this.http.get<ActivityItem[]>('/api/dashboard/activity', { params: toParams({ take }) }); }
}
