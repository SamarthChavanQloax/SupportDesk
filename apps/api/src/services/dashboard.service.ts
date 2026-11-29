import { Prisma, Role, TicketPriority, TicketStatus } from '@prisma/client';
import { prisma } from '../repositories/prisma.client';
import { AuthUser } from '../middlewares/auth.middleware';

export class DashboardService {
  /**
   * Build a dynamic, role-scoped dashboard payload tailored to Customer, Agent, or Admin.
   */
  async getStats(user: AuthUser) {
    const baseWhere: Prisma.TicketWhereInput = {
      deletedAt: null,
      ...(user.role === Role.customer ? { customerId: user.id } : {}),
    };

    const ticketSelect = {
      id: true,
      reference: true,
      title: true,
      status: true,
      priority: true,
      category: true,
      createdAt: true,
      updatedAt: true,
      customer: { select: { id: true, name: true, email: true } },
      assignee: { select: { id: true, name: true, email: true } },
    };

    const [statusGroups, priorityGroups, categoryGroups, recentTickets] = await Promise.all([
      prisma.ticket.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.ticket.groupBy({
        by: ['priority'],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.ticket.groupBy({
        by: ['category'],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.ticket.findMany({
        where: baseWhere,
        select: ticketSelect,
        orderBy: { updatedAt: 'desc' },
        take: 6,
      }),
    ]);

    const byStatus: Record<TicketStatus, number> = {
      open: 0,
      in_progress: 0,
      waiting_on_customer: 0,
      resolved: 0,
      closed: 0,
    };
    for (const row of statusGroups) {
      byStatus[row.status] = row._count._all;
    }

    const byPriority: Record<TicketPriority, number> = {
      P1: 0,
      P2: 0,
      P3: 0,
      P4: 0,
    };
    for (const row of priorityGroups) {
      byPriority[row.priority] = row._count._all;
    }

    const byCategory = categoryGroups
      .map((row) => ({
        category: row.category || 'Uncategorized',
        count: row._count._all,
      }))
      .sort((a, b) => b.count - a.count);

    const totalTickets = Object.values(byStatus).reduce((sum, n) => sum + n, 0);

    // Role-specific operational queues and metrics
    let assignedToMeCount = 0;
    let unassignedCount = 0;
    let criticalActiveCount = 0;
    let myAssignedTickets: any[] = [];
    let unassignedTickets: any[] = [];
    let waitingOnMeTickets: any[] = [];
    let adminData: Record<string, unknown> | undefined;

    if (user.role === Role.customer) {
      waitingOnMeTickets = await prisma.ticket.findMany({
        where: { ...baseWhere, status: TicketStatus.waiting_on_customer },
        select: ticketSelect,
        orderBy: { updatedAt: 'desc' },
        take: 5,
      });
    } else {
      const activeStatuses = [
        TicketStatus.open,
        TicketStatus.in_progress,
        TicketStatus.waiting_on_customer,
      ];

      [
        assignedToMeCount,
        unassignedCount,
        criticalActiveCount,
        myAssignedTickets,
        unassignedTickets,
      ] = await Promise.all([
        prisma.ticket.count({
          where: { ...baseWhere, assigneeId: user.id, status: { in: activeStatuses } },
        }),
        prisma.ticket.count({
          where: { ...baseWhere, assigneeId: null, status: { in: activeStatuses } },
        }),
        prisma.ticket.count({
          where: {
            ...baseWhere,
            priority: { in: [TicketPriority.P1, TicketPriority.P2] },
            status: { in: activeStatuses },
          },
        }),
        prisma.ticket.findMany({
          where: { ...baseWhere, assigneeId: user.id, status: { in: activeStatuses } },
          select: ticketSelect,
          orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
          take: 5,
        }),
        prisma.ticket.findMany({
          where: { ...baseWhere, assigneeId: null, status: { in: activeStatuses } },
          select: ticketSelect,
          orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
          take: 5,
        }),
      ]);
    }

    if (user.role === Role.admin) {
      const [userGroups, activeUsersCount, staffList, recentAuditLogs] = await Promise.all([
        prisma.user.groupBy({
          by: ['role'],
          _count: { _all: true },
        }),
        prisma.user.count({ where: { isActive: true } }),
        prisma.user.findMany({
          where: { role: { in: [Role.agent, Role.admin] }, isActive: true },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            _count: {
              select: {
                assignedTickets: {
                  where: {
                    deletedAt: null,
                    status: { in: [TicketStatus.open, TicketStatus.in_progress, TicketStatus.waiting_on_customer] },
                  },
                },
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        prisma.auditLog.findMany({
          select: {
            id: true,
            action: true,
            fieldChanged: true,
            oldValue: true,
            newValue: true,
            createdAt: true,
            actor: { select: { id: true, name: true, role: true } },
            ticket: { select: { id: true, reference: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
      ]);

      const roleCounts: Record<Role, number> = { customer: 0, agent: 0, admin: 0 };
      for (const ug of userGroups) {
        roleCounts[ug.role] = ug._count._all;
      }
      const totalUsers = Object.values(roleCounts).reduce((a, b) => a + b, 0);

      adminData = {
        userStats: {
          totalUsers,
          activeUsers: activeUsersCount,
          inactiveUsers: totalUsers - activeUsersCount,
          byRole: roleCounts,
        },
        agentWorkload: staffList.map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          role: s.role,
          activeAssignedCount: s._count.assignedTickets,
        })),
        recentAuditLogs,
      };
    }

    return {
      role: user.role,
      summary: {
        totalTickets,
        openTickets: byStatus.open,
        inProgressTickets: byStatus.in_progress,
        waitingOnCustomerTickets: byStatus.waiting_on_customer,
        resolvedTickets: byStatus.resolved,
        closedTickets: byStatus.closed,
        assignedToMeCount,
        unassignedCount,
        criticalActiveCount,
      },
      byStatus,
      byPriority,
      byCategory,
      recentTickets,
      waitingOnMeTickets,
      myAssignedTickets,
      unassignedTickets,
      ...(adminData ? { admin: adminData } : {}),
    };
  }
}

export const dashboardService = new DashboardService();

