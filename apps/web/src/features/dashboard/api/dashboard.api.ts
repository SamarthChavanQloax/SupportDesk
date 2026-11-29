import { apiClient } from '../../../lib/api-client';
import type { TicketPriority, TicketStatus } from '../../tickets/api/tickets.api';
import type { UserRole } from '../../../lib/auth';

export interface DashboardTicketItem {
  id: number;
  reference: string;
  title: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: { id: number; name: string; email: string } | null;
  assignee?: { id: number; name: string; email: string } | null;
}

export interface AdminAuditLogItem {
  id: number;
  action: string;
  fieldChanged: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  actor: { id: number; name: string; role: UserRole } | null;
  ticket: { id: number; reference: string; title: string };
}

export interface AgentWorkloadItem {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  activeAssignedCount: number;
}

export interface DashboardStats {
  role: UserRole;
  summary: {
    totalTickets: number;
    openTickets: number;
    inProgressTickets: number;
    waitingOnCustomerTickets: number;
    resolvedTickets: number;
    closedTickets: number;
    assignedToMeCount: number;
    unassignedCount: number;
    criticalActiveCount: number;
  };
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<TicketPriority, number>;
  byCategory: Array<{ category: string; count: number }>;
  recentTickets: DashboardTicketItem[];
  waitingOnMeTickets: DashboardTicketItem[];
  myAssignedTickets: DashboardTicketItem[];
  unassignedTickets: DashboardTicketItem[];
  admin?: {
    userStats: {
      totalUsers: number;
      activeUsers: number;
      inactiveUsers: number;
      byRole: Record<UserRole, number>;
    };
    agentWorkload: AgentWorkloadItem[];
    recentAuditLogs: AdminAuditLogItem[];
  };
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const response = await apiClient.get<DashboardStats>('/dashboard/stats');
  return response.data;
}

