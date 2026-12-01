import { prisma } from '../repositories/prisma.client';
import { getSlaPolicy, updateSlaPolicy, SlaPolicyConfig } from '../config/sla-policy';
import { getAiUsageSummary } from '../ai/usage-logger';
import { ConflictError, NotFoundError } from '../errors/app.error';
import { CreateTagDTO } from '../validations/admin.validation';
import { Role, TicketStatus } from '@prisma/client';

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

export class AdminService {
  getSlaPolicy(): SlaPolicyConfig {
    return getSlaPolicy();
  }

  saveSlaPolicy(next: SlaPolicyConfig): SlaPolicyConfig {
    return updateSlaPolicy(next);
  }

  async createTag(dto: CreateTagDTO) {
    const existing = await prisma.tag.findUnique({ where: { name: dto.name } });
    if (existing) {
      throw new ConflictError(`Tag '${dto.name}' already exists`);
    }
    return prisma.tag.create({
      data: {
        name: dto.name,
        color: dto.color ?? '#2563EB',
      },
    });
  }

  async deleteTag(tagId: number) {
    const tag = await prisma.tag.findUnique({ where: { id: tagId } });
    if (!tag) {
      throw new NotFoundError(`Tag with ID ${tagId} not found`);
    }
    await prisma.tag.delete({ where: { id: tagId } });
    return { deleted: true, id: tagId };
  }

  getAiUsage() {
    return getAiUsageSummary();
  }

  async listDeletedTickets() {
    return prisma.ticket.findMany({
      where: { deletedAt: { not: null } },
      select: {
        id: true,
        reference: true,
        title: true,
        status: true,
        priority: true,
        category: true,
        deletedAt: true,
        createdAt: true,
        customer: { select: { id: true, name: true, email: true } },
        assignee: { select: { id: true, name: true, email: true } },
      },
      orderBy: { deletedAt: 'desc' },
      take: 50,
    });
  }

  async restoreTicket(ticketId: number, adminId: number) {
    const ticket = await prisma.ticket.findFirst({
      where: { id: ticketId, deletedAt: { not: null } },
    });
    if (!ticket) {
      throw new NotFoundError(`Soft-deleted ticket with ID ${ticketId} not found`);
    }

    const restored = await prisma.ticket.update({
      where: { id: ticketId },
      data: { deletedAt: null },
    });

    await prisma.auditLog.create({
      data: {
        ticketId,
        actorId: adminId,
        action: 'ticket_restored',
        fieldChanged: 'deletedAt',
        oldValue: ticket.deletedAt?.toISOString() ?? null,
        newValue: null,
      },
    });

    return restored;
  }

  async exportReport(type: 'tickets' | 'agents' | 'audit', format: 'csv' | 'json') {
    if (type === 'tickets') {
      const rows = await prisma.ticket.findMany({
        where: { deletedAt: null },
        include: {
          customer: { select: { name: true, email: true } },
          assignee: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });

      if (format === 'json') {
        return {
          fileName: 'supportdesk-tickets.json',
          mimeType: 'application/json',
          content: JSON.stringify(rows, null, 2),
        };
      }

      const csv = toCsv(
        ['ID', 'Reference', 'Title', 'Status', 'Priority', 'Category', 'Customer', 'Assignee', 'SLA Due', 'Created At', 'Resolved At'],
        rows.map((t) => [
          t.id,
          t.reference,
          t.title,
          t.status,
          t.priority,
          t.category ?? '',
          t.customer?.email ?? '',
          t.assignee?.email ?? 'Unassigned',
          t.slaDueTime?.toISOString() ?? '',
          t.createdAt.toISOString(),
          t.resolvedAt?.toISOString() ?? '',
        ])
      );
      return {
        fileName: 'supportdesk-tickets.csv',
        mimeType: 'text/csv; charset=utf-8',
        content: csv,
      };
    }

    if (type === 'agents') {
      const staff = await prisma.user.findMany({
        where: { role: { in: [Role.agent, Role.admin] } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          assignedTickets: {
            where: { deletedAt: null },
            select: { status: true },
          },
        },
        orderBy: { name: 'asc' },
      });

      const summary = staff.map((u) => {
        const total = u.assignedTickets.length;
        const resolved = u.assignedTickets.filter(
          (t) => t.status === TicketStatus.resolved || t.status === TicketStatus.closed
        ).length;
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
          totalAssigned: total,
          activeAssigned: total - resolved,
          resolvedOrClosed: resolved,
        };
      });

      if (format === 'json') {
        return {
          fileName: 'supportdesk-agent-metrics.json',
          mimeType: 'application/json',
          content: JSON.stringify(summary, null, 2),
        };
      }

      const csv = toCsv(
        ['ID', 'Name', 'Email', 'Role', 'Active', 'Total Assigned', 'Active Assigned', 'Resolved/Closed'],
        summary.map((s) => [
          s.id,
          s.name,
          s.email,
          s.role,
          s.isActive,
          s.totalAssigned,
          s.activeAssigned,
          s.resolvedOrClosed,
        ])
      );
      return {
        fileName: 'supportdesk-agent-metrics.csv',
        mimeType: 'text/csv; charset=utf-8',
        content: csv,
      };
    }

    // audit
    const logs = await prisma.auditLog.findMany({
      include: {
        actor: { select: { name: true, email: true, role: true } },
        ticket: { select: { reference: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    if (format === 'json') {
      return {
        fileName: 'supportdesk-audit-logs.json',
        mimeType: 'application/json',
        content: JSON.stringify(logs, null, 2),
      };
    }

    const csv = toCsv(
      ['Log ID', 'Ticket Ref', 'Actor', 'Action', 'Field', 'Old Value', 'New Value', 'Timestamp'],
      logs.map((l) => [
        l.id,
        l.ticket.reference,
        l.actor?.email ?? 'System',
        l.action,
        l.fieldChanged ?? '',
        l.oldValue ?? '',
        l.newValue ?? '',
        l.createdAt.toISOString(),
      ])
    );
    return {
      fileName: 'supportdesk-audit-logs.csv',
      mimeType: 'text/csv; charset=utf-8',
      content: csv,
    };
  }
}

export const adminService = new AdminService();

