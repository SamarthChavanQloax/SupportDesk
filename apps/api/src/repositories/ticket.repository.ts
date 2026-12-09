import { prisma } from './prisma.client';
import { TicketStatus, TicketPriority, Ticket } from '@prisma/client';

export { TicketStatus, TicketPriority, Ticket };

export interface TicketFilterOptions {
  status?: TicketStatus;
  priority?: TicketPriority;
  customerId?: number;
  assigneeId?: number;
  tagId?: number;
  unassigned?: boolean;
  overdue?: boolean;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  includeDeleted?: boolean;
}

export interface CreateTicketData {
  reference: string;
  title: string;
  description: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: string | null;
  slaDueTime?: Date | null;
  customerId: number;
  assigneeId?: number | null;
}

export interface UpdateTicketData {
  title?: string;
  description?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: string | null;
  assigneeId?: number | null;
  resolvedAt?: Date | null;
  closedAt?: Date | null;
}

export class TicketRepository {
  /**
   * Helper to construct Prisma WHERE query matching security and filter rules
   */
  private buildWhereClause(filters: TicketFilterOptions): Record<string, unknown> {
    const where: Record<string, unknown> = {};

    if (!filters.includeDeleted) {
      where.deletedAt = null;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.priority) {
      where.priority = filters.priority;
    }

    if (filters.customerId !== undefined) {
      where.customerId = filters.customerId;
    }

    if (filters.assigneeId !== undefined) {
      where.assigneeId = filters.assigneeId;
    } else if (filters.unassigned) {
      where.assigneeId = null;
    }

    if (filters.tagId !== undefined) {
      where.ticketTags = { some: { tagId: filters.tagId } };
    }

    if (filters.overdue) {
      where.slaDueTime = { lt: new Date() };
      where.status = {
        in: ['open', 'in_progress', 'waiting_on_customer'],
      };
    }

    if (filters.search && filters.search.trim()) {
      const term = filters.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { reference: { contains: term, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  /**
   * Retrieve tickets with optional filtering
   */
  async findMany(filters: TicketFilterOptions = {}): Promise<Ticket[]> {
    const where = this.buildWhereClause(filters);
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder || 'desc';

    return prisma.ticket.findMany({
      where,
      orderBy: {
        [sortBy]: sortOrder,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });
  }

  /**
   * Retrieve paginated tickets with total count matching exact scope
   */
  async findManyWithPagination(filters: TicketFilterOptions = {}): Promise<{
    tickets: Ticket[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const where = this.buildWhereClause(filters);
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder || 'desc';

    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? filters.limit : 10;
    const skip = (page - 1) * limit;
    const take = limit;

    const [tickets, total] = await Promise.all([
      prisma.ticket.findMany({
        where,
        skip,
        take,
        orderBy: {
          [sortBy]: sortOrder,
        },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
          assignee: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
          comments: {
            where: {
              isInternal: false,
              deletedAt: null,
              author: { role: { in: ['agent', 'admin'] } },
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true },
          },
          ticketTags: {
            include: {
              tag: { select: { id: true, name: true, color: true } },
            },
          },
        },
      }),
      prisma.ticket.count({ where }),
    ]);

    const enrichedTickets = tickets.map((t) => {
      const { comments, ...rest } = t as Ticket & { comments?: { createdAt: Date }[] };
      return {
        ...rest,
        lastAgentReplyAt: comments?.[0]?.createdAt ?? null,
      };
    });

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      tickets: enrichedTickets,
      total,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Find a single ticket by its numerical ID, optionally scoped to a customer
   */
  async findById(id: number, includeDeleted = false, customerId?: number): Promise<Ticket | null> {
    const where: Record<string, unknown> = { id };
    if (!includeDeleted) {
      where.deletedAt = null;
    }
    if (customerId !== undefined) {
      where.customerId = customerId;
    }

    return prisma.ticket.findFirst({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        comments: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            body: true,
            isInternal: true,
            createdAt: true,
            author: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
        },
        attachments: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            ticketId: true,
            commentId: true,
            uploaderId: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            createdAt: true,
            uploader: {
              select: { id: true, name: true, role: true },
            },
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            id: true,
            action: true,
            fieldChanged: true,
            oldValue: true,
            newValue: true,
            createdAt: true,
            actor: {
              select: { id: true, name: true, role: true },
            },
          },
        },
        ticketTags: {
          include: {
            tag: { select: { id: true, name: true, color: true } },
          },
        },
      },
    });
  }

  /**
   * Find a ticket by its unique reference code (e.g. TCK-2026-0001)
   */
  async findByReference(reference: string): Promise<Ticket | null> {
    return prisma.ticket.findUnique({
      where: { reference },
    });
  }

  async createAuditLogs(
    logs: Array<{
      ticketId: number;
      actorId?: number;
      action: string;
      fieldChanged: string;
      oldValue: string | null;
      newValue: string | null;
    }>
  ): Promise<void> {
    if (logs.length === 0) return;
    await prisma.auditLog.createMany({ data: logs });
  }

  /**
   * Insert a new ticket record
   */
  async create(data: CreateTicketData): Promise<Ticket> {
    return prisma.ticket.create({
      data: {
        reference: data.reference,
        title: data.title,
        description: data.description,
        status: data.status ?? 'open',
        priority: data.priority ?? 'P3',
        category: data.category ?? null,
        slaDueTime: data.slaDueTime ?? null,
        customerId: data.customerId,
        assigneeId: data.assigneeId ?? null,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Update an existing ticket record
   */
  async update(id: number, data: UpdateTicketData): Promise<Ticket> {
    return prisma.ticket.update({
      where: { id },
      data,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Perform soft-delete by setting deletedAt timestamp
   */
  async softDelete(id: number): Promise<Ticket> {
    return prisma.ticket.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  /**
   * Check if a user exists by ID (for foreign key validation)
   */
  async userExists(userId: number): Promise<boolean> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user !== null;
  }

  /**
   * Count total tickets (optionally including soft-deleted records for reference generation)
   */
  async count(includeDeleted = false): Promise<number> {
    return prisma.ticket.count({
      where: includeDeleted ? undefined : { deletedAt: null },
    });
  }
}

export const ticketRepository = new TicketRepository();
