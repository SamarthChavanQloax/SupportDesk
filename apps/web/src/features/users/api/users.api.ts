import { apiClient, type ApiMeta } from '../../../lib/api-client';
import type { AuthUser, UserRole } from '../../../lib/auth';

export interface AgentOption {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    createdTickets: number;
    assignedTickets: number;
  };
}

export interface UserQueryParams {
  role?: UserRole;
  isActive?: 'true' | 'false';
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface UpdateUserPayload {
  name?: string;
  role?: UserRole;
  isActive?: boolean;
}

export async function fetchAgents(): Promise<AgentOption[]> {
  const response = await apiClient.get<AgentOption[]>('/users/agents');
  return response.data;
}

export async function fetchUsers(
  params: UserQueryParams = {}
): Promise<{ users: ManagedUser[]; meta: ApiMeta }> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  if (params.role) qs.set('role', params.role);
  if (params.isActive) qs.set('isActive', params.isActive);
  if (params.search?.trim()) qs.set('search', params.search.trim());

  const response = await apiClient.get<ManagedUser[]>(`/users?${qs.toString()}`);
  return {
    users: response.data,
    meta: response.meta ?? {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      total: response.data.length,
      totalPages: 1,
    },
  };
}

export async function createUser(payload: CreateUserPayload): Promise<ManagedUser> {
  const response = await apiClient.post<ManagedUser>('/users', payload);
  return response.data;
}

export async function updateUser(id: number, payload: UpdateUserPayload): Promise<ManagedUser> {
  const response = await apiClient.patch<ManagedUser>(`/users/${id}`, payload);
  return response.data;
}

export async function updateMyProfile(name: string): Promise<AuthUser> {
  const response = await apiClient.patch<AuthUser>('/auth/profile', { name });
  return response.data;
}

export async function changeMyPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ message: string }> {
  const response = await apiClient.patch<{ message: string }>('/auth/password', {
    currentPassword,
    newPassword,
  });
  return response.data;
}

export async function adminResetUserPassword(
  userId: number,
  newPassword: string
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>(
    `/users/${userId}/reset-password`,
    { newPassword }
  );
  return response.data;
}

export interface SlaPolicy {
  P1: number;
  P2: number;
  P3: number;
  P4: number;
}

export interface AiUsageSummary {
  totalRequests: number;
  successCount: number;
  failureCount: number;
  fallbackRatePercent: number;
  totalTokens: number;
  totalCostUsd: number;
  avgDurationMs: number;
  recentLogs: Array<{
    timestamp: string;
    feature: string;
    model: string;
    ticketId: number | null;
    totalTokens: number;
    estimatedCostUsd: number;
    durationMs: number;
    success: boolean;
    errorMessage: string | null;
  }>;
}

export interface DeletedTicketRow {
  id: number;
  reference: string;
  title: string;
  status: string;
  priority: string;
  category: string | null;
  deletedAt: string;
  customer?: { name: string; email: string } | null;
}

export async function fetchSlaPolicy(): Promise<SlaPolicy> {
  const res = await apiClient.get<SlaPolicy>('/admin/sla-policy');
  return res.data;
}

export async function updateSlaPolicy(policy: SlaPolicy): Promise<SlaPolicy> {
  const res = await apiClient.patch<SlaPolicy>('/admin/sla-policy', policy);
  return res.data;
}

export async function createTag(name: string, color: string) {
  const res = await apiClient.post('/admin/tags', { name, color });
  return res.data;
}

export async function deleteTag(tagId: number) {
  const res = await apiClient.delete(`/admin/tags/${tagId}`);
  return res.data;
}

export async function fetchAiUsage(): Promise<AiUsageSummary> {
  const res = await apiClient.get<AiUsageSummary>('/admin/ai-usage');
  return res.data;
}

export async function fetchDeletedTickets(): Promise<DeletedTicketRow[]> {
  const res = await apiClient.get<DeletedTicketRow[]>('/admin/tickets/deleted');
  return res.data;
}

export async function restoreDeletedTicket(ticketId: number) {
  const res = await apiClient.post(`/admin/tickets/${ticketId}/restore`, {});
  return res.data;
}

export async function downloadAdminExport(
  type: 'tickets' | 'agents' | 'audit',
  format: 'csv' | 'json',
  accessToken: string | null
): Promise<void> {
  const baseUrl =
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
    'http://localhost:3000';
  const res = await fetch(
    `${baseUrl.replace(/\/+$/, '')}/admin/reports/export?type=${type}&format=${format}`,
    {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    }
  );
  if (!res.ok) {
    throw new Error('Failed to export report');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `supportdesk-${type}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
