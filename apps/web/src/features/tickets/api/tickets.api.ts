import { apiClient, type ApiMeta } from '../../../lib/api-client';

export type TicketStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_on_customer'
  | 'resolved'
  | 'closed';

export type TicketPriority = 'P1' | 'P2' | 'P3' | 'P4';

export interface TicketUserSummary {
  id: number;
  name: string;
  email: string;
  role?: string;
}

export interface TicketCommentAuthor {
  id: number;
  name: string;
  email: string;
  role?: string;
}

export interface TicketComment {
  id: number;
  body: string;
  isInternal: boolean;
  ticketId: number;
  authorId: number;
  createdAt: string;
  author?: TicketCommentAuthor;
}

export interface TicketAttachment {
  id: number;
  ticketId: number;
  commentId: number | null;
  uploaderId: number;
  fileName: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
  uploader?: { id: number; name: string; role?: string };
}

export interface TicketCsat {
  rating: number;
  comment: string | null;
  ratedAt: string;
}

export interface TagItem {
  id: number;
  name: string;
  color: string | null;
}

export interface TicketTagItem {
  ticketId: number;
  tagId: number;
  tag: TagItem;
}

export interface TicketAuditLogItem {
  id: number;
  action: string;
  fieldChanged: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  actor: { id: number; name: string; role?: string } | null;
}

export interface Ticket {
  id: number;
  reference: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: string | null;
  slaDueTime?: string | null;
  lastAgentReplyAt?: string | null;
  customerId: number;
  assigneeId: number | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
  customer?: TicketUserSummary;
  assignee?: TicketUserSummary | null;
  comments?: TicketComment[];
  attachments?: TicketAttachment[];
  ticketTags?: TicketTagItem[];
  auditLogs?: TicketAuditLogItem[];
  csat?: TicketCsat | null;
}

export type TicketSummary = Ticket;

export interface TicketQueryParams {
  page?: number;
  limit?: number;
  status?: TicketStatus;
  priority?: TicketPriority;
  assigneeId?: number;
  tagId?: number;
  unassigned?: boolean;
  overdue?: boolean;
  search?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'status' | 'title';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateTicketPayload {
  title: string;
  description: string;
  priority?: TicketPriority;
  category?: string;
  customerId?: number;
  assigneeId?: number | null;
}

export interface UpdateTicketPayload {
  title?: string;
  description?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: string;
  assigneeId?: number | null;
}

export interface CreateCommentPayload {
  body: string;
  isInternal?: boolean;
}

/**
 * Fetch server-paginated and filtered tickets list
 */
export async function fetchTickets(
  params?: TicketQueryParams,
): Promise<{ tickets: Ticket[]; meta: ApiMeta }> {
  const query = new URLSearchParams();

  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.status) query.set('status', params.status);
  if (params?.priority) query.set('priority', params.priority);
  if (params?.assigneeId) query.set('assigneeId', String(params.assigneeId));
  if (params?.tagId) query.set('tagId', String(params.tagId));
  if (params?.unassigned) query.set('unassigned', 'true');
  if (params?.overdue) query.set('overdue', 'true');
  if (params?.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params?.sortBy) query.set('sortBy', params.sortBy);
  if (params?.sortOrder) query.set('sortOrder', params.sortOrder);

  const queryString = query.toString();
  const endpoint = queryString ? `/tickets?${queryString}` : '/tickets';
  const response = await apiClient.get<Ticket[]>(endpoint);

  return {
    tickets: response.data,
    meta: response.meta,
  };
}

/**
 * Fetch a single ticket by its integer ID
 */
export async function fetchTicketById(id: number): Promise<Ticket> {
  const response = await apiClient.get<Ticket>(`/tickets/${id}`);
  return response.data;
}

/**
 * Create a new ticket
 */
export async function createTicket(payload: CreateTicketPayload): Promise<Ticket> {
  const response = await apiClient.post<Ticket>('/tickets', payload);
  return response.data;
}

export async function uploadTicketAttachment(
  ticketId: number,
  file: File,
  commentId?: number
): Promise<TicketAttachment> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

  const response = await apiClient.post<TicketAttachment>(
    `/tickets/${ticketId}/attachments`,
    {
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      dataBase64,
      ...(commentId ? { commentId } : {}),
    }
  );
  return response.data;
}

export async function deleteTicketAttachment(
  ticketId: number,
  attachmentId: number
): Promise<{ deleted: boolean; id: number }> {
  const response = await apiClient.delete<{ deleted: boolean; id: number }>(
    `/tickets/${ticketId}/attachments/${attachmentId}`
  );
  return response.data;
}

export async function fetchAttachmentBlobUrl(
  ticketId: number,
  attachmentId: number,
  accessToken: string | null
): Promise<string> {
  const baseUrl =
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
    'http://localhost:3000';
  const res = await fetch(
    `${baseUrl.replace(/\/+$/, '')}/tickets/${ticketId}/attachments/${attachmentId}/download`,
    {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    }
  );
  if (!res.ok) {
    throw new Error('Failed to download attachment');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function rateTicket(
  ticketId: number,
  rating: number,
  comment?: string
): Promise<TicketCsat> {
  const response = await apiClient.post<TicketCsat>(
    `/tickets/${ticketId}/rating`,
    { rating, ...(comment?.trim() ? { comment: comment.trim() } : {}) }
  );
  return response.data;
}

export async function fetchTags(): Promise<TagItem[]> {
  const response = await apiClient.get<TagItem[]>('/tickets/tags');
  return response.data;
}

export async function addTagToTicket(ticketId: number, tagId: number): Promise<TagItem> {
  const response = await apiClient.post<TagItem>(`/tickets/${ticketId}/tags`, { tagId });
  return response.data;
}

export async function removeTagFromTicket(
  ticketId: number,
  tagId: number
): Promise<{ removed: boolean; ticketId: number; tagId: number }> {
  const response = await apiClient.delete<{ removed: boolean; ticketId: number; tagId: number }>(
    `/tickets/${ticketId}/tags/${tagId}`
  );
  return response.data;
}

export async function bulkUpdateTickets(payload: {
  ticketIds: number[];
  action: 'assign' | 'status';
  assigneeId?: number | null;
  status?: TicketStatus;
}): Promise<{ updatedCount: number }> {
  const response = await apiClient.post<{ updatedCount: number }>('/tickets/bulk', payload);
  return response.data;
}

/**
 * Update a ticket's status, priority, or other metadata
 */
export async function updateTicket(
  id: number,
  payload: UpdateTicketPayload,
): Promise<Ticket> {
  const response = await apiClient.patch<Ticket>(`/tickets/${id}`, payload);
  return response.data;
}

/**
 * Fetch comments for a specific ticket
 */
export async function fetchComments(ticketId: number): Promise<TicketComment[]> {
  const response = await apiClient.get<TicketComment[]>(`/tickets/${ticketId}/comments`);
  return response.data;
}

/**
 * Add a comment to a ticket
 */
export async function createComment(
  ticketId: number,
  payload: CreateCommentPayload,
): Promise<TicketComment> {
  const response = await apiClient.post<TicketComment>(
    `/tickets/${ticketId}/comments`,
    payload,
  );
  return response.data;
}

export interface AiCategorizeResult {
  category: string;
  priority: TicketPriority;
  confidence: number;
  reasoning: string;
}

export interface StreamSuggestReplyCallbacks {
  onChunk: (chunk: string) => void;
  onDone?: (meta?: any) => void;
  onError?: (err: Error) => void;
}

/**
 * Stream a suggested reply draft from backend AI service
 */
export async function streamSuggestReply(
  ticketId: number,
  callbacks: StreamSuggestReplyCallbacks,
  signal?: AbortSignal
): Promise<void> {
  return apiClient.stream(`/tickets/${ticketId}/ai/suggest-reply`, callbacks, { signal });
}

/**
 * Auto-categorise and predict priority using backend Zod-validated AI service
 */
export async function categorizeTicket(payload: {
  ticketId?: number;
  title?: string;
  description?: string;
}): Promise<AiCategorizeResult> {
  const endpoint = payload.ticketId
    ? `/tickets/${payload.ticketId}/ai/categorize`
    : '/tickets/ai/categorize';
  const response = await apiClient.post<AiCategorizeResult>(endpoint, payload);
  return response.data;
}
