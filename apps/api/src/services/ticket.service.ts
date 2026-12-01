import { ticketRepository, TicketFilterOptions, CreateTicketData, UpdateTicketData, Ticket } from '../repositories/ticket.repository';
import { prisma } from '../repositories/prisma.client';
import { getSlaPolicy } from '../config/sla-policy';
import { NotFoundError, BadRequestError, ForbiddenError, UnauthorizedError } from '../errors/app.error';
import { filterCommentsForRole, Role } from '../utils/comment-visibility.util';

export interface UserContext {
  id: number;
  email: string;
  role: string;
}

export interface CreateTicketDTO {
  title: string;
  description: string;
  customerId?: number;
  priority?: 'P1' | 'P2' | 'P3' | 'P4';
  status?: 'open' | 'in_progress' | 'waiting_on_customer' | 'resolved' | 'closed';
  category?: string;
  assigneeId?: number;
  reference?: string;
}

export interface UpdateTicketDTO {
  title?: string;
  description?: string;
  priority?: 'P1' | 'P2' | 'P3' | 'P4';
  status?: 'open' | 'in_progress' | 'waiting_on_customer' | 'resolved' | 'closed';
  category?: string;
  assigneeId?: number | null;
}

export class TicketService {
  /**
   * Retrieve all tickets matching optional query filters with ownership scoping & pagination
   * Security Rule:
   * - Customers can see ONLY their own tickets (customerId = currentUser.id).
   * - Agents and Admins can see all tickets.
   */
  async getAllTickets(filters: TicketFilterOptions = {}, currentUser?: UserContext) {
    if (!currentUser) {
      throw new UnauthorizedError('Authentication required');
    }

    const scopedFilters = { ...filters };

    if (currentUser.role === 'customer') {
      scopedFilters.customerId = currentUser.id;
    }

    return ticketRepository.findManyWithPagination(scopedFilters);
  }

  /**
   * Retrieve a single ticket by ID with ownership check
   * Security Rule:
   * - Customers can access ONLY their own ticket.
   * - If a customer requests another customer's ticket, return NotFoundError
   *   (avoids leaking the existence of other tickets, preventing ID enumeration).
   * - Internal comments included on the ticket are stripped for customers.
   */
  async getTicketById(id: number, currentUser?: UserContext) {
    if (!currentUser) {
      throw new UnauthorizedError('Authentication required');
    }

    const customerScope = currentUser.role === 'customer' ? currentUser.id : undefined;
    const ticket = await ticketRepository.findById(id, false, customerScope);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${id}`);
    }

    type TicketWithExtras = Ticket & {
      comments?: { isInternal: boolean }[];
      auditLogs?: Array<{
        id: number;
        action: string;
        fieldChanged: string | null;
        oldValue: string | null;
        newValue: string | null;
        createdAt: Date;
      }>;
    };
    const ticketWithExtras = ticket as TicketWithExtras;
    const hasAuditLogs = Array.isArray(ticketWithExtras.auditLogs);
    const csatLog = ticketWithExtras.auditLogs?.find((a) => a.action === 'csat_rated');
    const csat = csatLog
      ? {
          rating: Number(csatLog.newValue) || 5,
          comment: csatLog.oldValue,
          ratedAt: csatLog.createdAt,
        }
      : null;

    if (Array.isArray(ticketWithExtras.comments)) {
      const role: Role =
        currentUser.role === 'agent' || currentUser.role === 'admin' ? currentUser.role : 'customer';
      return {
        ...ticketWithExtras,
        comments: filterCommentsForRole(ticketWithExtras.comments, role),
        ...(hasAuditLogs ? { csat } : {}),
      };
    }

    return hasAuditLogs ? { ...ticketWithExtras, csat } : ticket;
  }

  /**
   * Create a new ticket with business validation and reference generation
   * Security Rule:
   * - For customers, customerId is ALWAYS set to currentUser.id
   *   (prevents parameter tampering / BOLA / IDOR).
   */
  async createTicket(dto: CreateTicketDTO, currentUser?: UserContext) {
    const customerId = currentUser?.role === 'customer'
      ? currentUser.id
      : (dto.customerId || currentUser?.id);

    if (!customerId) {
      throw new BadRequestError('Customer ID is required');
    }

    // 1. Verify customer exists
    const customerExists = await ticketRepository.userExists(customerId);
    if (!customerExists) {
      throw new BadRequestError(`Customer with ID ${customerId} does not exist`);
    }

    // 2. Verify assignee exists if provided
    if (dto.assigneeId !== undefined && dto.assigneeId !== null) {
      const assigneeExists = await ticketRepository.userExists(dto.assigneeId);
      if (!assigneeExists) {
        throw new BadRequestError(`Assignee with ID ${dto.assigneeId} does not exist`);
      }
    }

    // 3. Generate unique human-readable reference if not explicitly supplied
    let reference = dto.reference;
    if (!reference) {
      const totalCount = await ticketRepository.count(true);
      const currentYear = new Date().getFullYear();
      const sequence = String(totalCount + 1).padStart(4, '0');
      reference = `TCK-${currentYear}-${sequence}`;

      // Guarantee collision-free reference
      let existing = await ticketRepository.findByReference(reference);
      let attempts = 0;
      while (existing && attempts < 10) {
        attempts++;
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        reference = `TCK-${currentYear}-${randomSuffix}`;
        existing = await ticketRepository.findByReference(reference);
      }
    }

    const priority = dto.priority ?? 'P3';
    const slaHoursByPriority = getSlaPolicy();
    const slaDueTime = new Date(
      Date.now() + slaHoursByPriority[priority] * 60 * 60 * 1000
    );

    const createData: CreateTicketData = {
      reference,
      title: dto.title.trim(),
      description: dto.description.trim(),
      status: dto.status ?? 'open',
      priority,
      category: dto.category?.trim() || null,
      slaDueTime,
      customerId,
      assigneeId: dto.assigneeId || null,
    };

    return ticketRepository.create(createData);
  }

  /**
   * Update existing ticket with state-transition validation and ownership check
   */
  async updateTicket(id: number, dto: UpdateTicketDTO, currentUser?: UserContext) {
    // 1. Verify ticket exists and is accessible
    const customerScope = currentUser?.role === 'customer' ? currentUser.id : undefined;
    const existingTicket = await ticketRepository.findById(id, false, customerScope);
    if (!existingTicket) {
      throw new NotFoundError(`Ticket with ID ${id}`);
    }

    // 2. Customers cannot reassign tickets or set internal agent-only statuses
    if (currentUser?.role === 'customer') {
      if (dto.assigneeId !== undefined) {
        throw new ForbiddenError('Customers cannot assign or reassign tickets');
      }
      if (dto.status !== undefined) {
        const allowedCustomerTarget =
          dto.status === 'resolved' ||
          dto.status === 'closed' ||
          (dto.status === 'open' &&
            (existingTicket.status === 'resolved' ||
              existingTicket.status === 'closed'));
        if (!allowedCustomerTarget) {
          throw new ForbiddenError(
            'Customers can only mark a ticket as resolved/closed or reopen a resolved/closed ticket.'
          );
        }
      }
    }

    // 3. Verify assignee exists if assigned
    if (dto.assigneeId !== undefined && dto.assigneeId !== null) {
      const assigneeExists = await ticketRepository.userExists(dto.assigneeId);
      if (!assigneeExists) {
        throw new BadRequestError(`Assignee with ID ${dto.assigneeId} does not exist`);
      }
    }

    const updateData: UpdateTicketData = {};

    if (dto.title !== undefined) updateData.title = dto.title.trim();
    if (dto.description !== undefined) updateData.description = dto.description.trim();
    if (dto.priority !== undefined) updateData.priority = dto.priority;
    if (dto.category !== undefined) updateData.category = dto.category.trim();
    if (dto.assigneeId !== undefined) updateData.assigneeId = dto.assigneeId;

    if (dto.status !== undefined) {
      updateData.status = dto.status;
      if (dto.status === 'resolved' && !existingTicket.resolvedAt) {
        updateData.resolvedAt = new Date();
      } else if (dto.status === 'closed') {
        updateData.closedAt = new Date();
        if (!existingTicket.resolvedAt) {
          updateData.resolvedAt = new Date();
        }
      } else if (
        dto.status === 'open' ||
        dto.status === 'in_progress' ||
        dto.status === 'waiting_on_customer'
      ) {
        updateData.resolvedAt = null;
        updateData.closedAt = null;
      }
    }

    const updated = await ticketRepository.update(id, updateData);

    // Record AuditLog entries for status, priority, or assignee changes (non-blocking)
    try {
      const logs: Array<{
        ticketId: number;
        actorId?: number;
        action: string;
        fieldChanged: string;
        oldValue: string | null;
        newValue: string | null;
      }> = [];
      if (dto.status !== undefined && dto.status !== existingTicket.status) {
        logs.push({
          ticketId: id,
          actorId: currentUser?.id,
          action: 'status_changed',
          fieldChanged: 'status',
          oldValue: existingTicket.status,
          newValue: dto.status,
        });
      }
      if (dto.priority !== undefined && dto.priority !== existingTicket.priority) {
        logs.push({
          ticketId: id,
          actorId: currentUser?.id,
          action: 'priority_changed',
          fieldChanged: 'priority',
          oldValue: existingTicket.priority,
          newValue: dto.priority,
        });
      }
      if (dto.assigneeId !== undefined && dto.assigneeId !== existingTicket.assigneeId) {
        logs.push({
          ticketId: id,
          actorId: currentUser?.id,
          action: 'assigned',
          fieldChanged: 'assigneeId',
          oldValue: existingTicket.assigneeId ? String(existingTicket.assigneeId) : 'Unassigned',
          newValue: dto.assigneeId ? String(dto.assigneeId) : 'Unassigned',
        });
      }
      if (logs.length > 0) {
        await ticketRepository.createAuditLogs?.(logs);
      }
    } catch {
      // Audit logging failure must not break primary ticket updates
    }

    return updated;
  }

  async listTags() {
    return prisma.tag.findMany({ orderBy: { name: 'asc' } });
  }

  async addTagToTicket(ticketId: number, tagId: number, currentUser?: UserContext) {
    const ticket = await ticketRepository.findById(ticketId, false);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${ticketId}`);
    }
    const tag = await prisma.tag.findUnique({ where: { id: tagId } });
    if (!tag) {
      throw new NotFoundError(`Tag with ID ${tagId}`);
    }

    await prisma.ticketTag.upsert({
      where: { ticketId_tagId: { ticketId, tagId } },
      update: {},
      create: { ticketId, tagId },
    });

    await prisma.auditLog.create({
      data: {
        ticketId,
        actorId: currentUser?.id,
        action: 'tag_added',
        fieldChanged: 'tag',
        newValue: tag.name,
      },
    });

    return tag;
  }

  async removeTagFromTicket(ticketId: number, tagId: number, currentUser?: UserContext) {
    const ticket = await ticketRepository.findById(ticketId, false);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${ticketId}`);
    }
    const tag = await prisma.tag.findUnique({ where: { id: tagId } });
    await prisma.ticketTag.deleteMany({ where: { ticketId, tagId } });

    if (tag) {
      await prisma.auditLog.create({
        data: {
          ticketId,
          actorId: currentUser?.id,
          action: 'tag_removed',
          fieldChanged: 'tag',
          oldValue: tag.name,
        },
      });
    }

    return { removed: true, ticketId, tagId };
  }

  async bulkUpdateTickets(
    dto: {
      ticketIds: number[];
      action: 'assign' | 'status';
      assigneeId?: number | null;
      status?: 'open' | 'in_progress' | 'waiting_on_customer' | 'resolved' | 'closed';
    },
    currentUser?: UserContext
  ) {
    if (dto.action === 'assign' && dto.assigneeId) {
      const exists = await ticketRepository.userExists(dto.assigneeId);
      if (!exists) {
        throw new BadRequestError(`Assignee with ID ${dto.assigneeId} does not exist`);
      }
    }
    if (dto.action === 'status' && !dto.status) {
      throw new BadRequestError('Status is required for bulk status update');
    }

    const now = new Date();
    const data: UpdateTicketData =
      dto.action === 'assign'
        ? { assigneeId: dto.assigneeId ?? null }
        : {
            status: dto.status,
            ...(dto.status === 'resolved' ? { resolvedAt: now } : {}),
            ...(dto.status === 'closed' ? { closedAt: now, resolvedAt: now } : {}),
          };

    const result = await prisma.ticket.updateMany({
      where: { id: { in: dto.ticketIds }, deletedAt: null },
      data,
    });

    if (dto.ticketIds.length > 0) {
      await prisma.auditLog.createMany({
        data: dto.ticketIds.map((ticketId) => ({
          ticketId,
          actorId: currentUser?.id,
          action: dto.action === 'assign' ? 'bulk_assigned' : 'bulk_status_changed',
          fieldChanged: dto.action === 'assign' ? 'assigneeId' : 'status',
          newValue:
            dto.action === 'assign'
              ? String(dto.assigneeId ?? 'Unassigned')
              : String(dto.status),
        })),
      });
    }

    return { updatedCount: result.count };
  }

  /**
   * Soft-delete ticket with ownership check
   */
  async deleteTicket(id: number, currentUser?: UserContext) {
    const customerScope = currentUser?.role === 'customer' ? currentUser.id : undefined;
    const existing = await ticketRepository.findById(id, false, customerScope);
    if (!existing) {
      throw new NotFoundError(`Ticket with ID ${id}`);
    }

    await ticketRepository.softDelete(id);
    return { id, deleted: true, message: `Ticket ${existing.reference} soft-deleted successfully` };
  }
}

export const ticketService = new TicketService();
