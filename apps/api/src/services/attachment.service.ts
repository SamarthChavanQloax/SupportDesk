import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { prisma } from '../repositories/prisma.client';
import { ticketRepository } from '../repositories/ticket.repository';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app.error';
import {
  CreateAttachmentDTO,
  MAX_ATTACHMENT_BYTES,
  RateTicketDTO,
} from '../validations/attachment.validation';
import { UserContext } from './ticket.service';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || 'attachment';
}

export class AttachmentService {
  async uploadAttachment(
    ticketId: number,
    currentUser: UserContext,
    dto: CreateAttachmentDTO
  ) {
    const customerScope =
      currentUser.role === 'customer' ? currentUser.id : undefined;
    const ticket = await ticketRepository.findById(ticketId, false, customerScope);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${ticketId}`);
    }

    // Strip optional data URI prefix if present (e.g., "data:image/png;base64,...")
    const rawBase64 = dto.dataBase64.includes(',')
      ? dto.dataBase64.split(',', 2)[1]
      : dto.dataBase64;
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0) {
      throw new BadRequestError('Uploaded file is empty.');
    }
    if (buffer.length > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestError('File size exceeds the 3 MB limit.');
    }

    const ticketDir = path.join(UPLOAD_ROOT, String(ticketId));
    fs.mkdirSync(ticketDir, { recursive: true });

    const safeName = sanitizeFileName(dto.fileName);
    const storedName = `${crypto.randomUUID()}-${safeName}`;
    const diskPath = path.join(ticketDir, storedName);
    fs.writeFileSync(diskPath, buffer);

    const record = await prisma.attachment.create({
      data: {
        ticketId,
        commentId: dto.commentId ?? null,
        uploaderId: currentUser.id,
        fileName: safeName,
        filePath: path.join(String(ticketId), storedName),
        fileSize: buffer.length,
        mimeType: dto.mimeType,
      },
      include: {
        uploader: { select: { id: true, name: true, role: true } },
      },
    });

    return record;
  }

  async getAttachmentForDownload(
    ticketId: number,
    attachmentId: number,
    currentUser: UserContext
  ) {
    const customerScope =
      currentUser.role === 'customer' ? currentUser.id : undefined;
    const ticket = await ticketRepository.findById(ticketId, false, customerScope);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${ticketId}`);
    }

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, ticketId },
    });
    if (!attachment) {
      throw new NotFoundError(`Attachment with ID ${attachmentId}`);
    }

    const absolutePath = path.resolve(UPLOAD_ROOT, attachment.filePath);
    if (!absolutePath.startsWith(UPLOAD_ROOT) || !fs.existsSync(absolutePath)) {
      throw new NotFoundError('Attachment file not found on storage.');
    }

    return { attachment, absolutePath };
  }

  async deleteAttachment(
    ticketId: number,
    attachmentId: number,
    currentUser: UserContext
  ) {
    const customerScope =
      currentUser.role === 'customer' ? currentUser.id : undefined;
    const ticket = await ticketRepository.findById(ticketId, false, customerScope);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${ticketId}`);
    }

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, ticketId },
    });
    if (!attachment) {
      throw new NotFoundError(`Attachment with ID ${attachmentId}`);
    }

    if (
      currentUser.role === 'customer' &&
      attachment.uploaderId !== currentUser.id
    ) {
      throw new ForbiddenError('You can only delete your own attachments.');
    }

    const absolutePath = path.resolve(UPLOAD_ROOT, attachment.filePath);
    if (absolutePath.startsWith(UPLOAD_ROOT) && fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }

    await prisma.attachment.delete({ where: { id: attachmentId } });
    return { deleted: true, id: attachmentId };
  }

  async rateTicket(
    ticketId: number,
    currentUser: UserContext,
    dto: RateTicketDTO
  ) {
    const customerScope =
      currentUser.role === 'customer' ? currentUser.id : undefined;
    const ticket = await ticketRepository.findById(ticketId, false, customerScope);
    if (!ticket) {
      throw new NotFoundError(`Ticket with ID ${ticketId}`);
    }

    if (ticket.status !== 'resolved' && ticket.status !== 'closed') {
      throw new BadRequestError(
        'Satisfaction ratings can only be submitted after a ticket is resolved or closed.'
      );
    }

    const existing = await prisma.auditLog.findFirst({
      where: { ticketId, action: 'csat_rated' },
    });

    if (existing) {
      const updated = await prisma.auditLog.update({
        where: { id: existing.id },
        data: {
          actorId: currentUser.id,
          oldValue: dto.comment?.trim() || null,
          newValue: String(dto.rating),
        },
      });
      return {
        rating: dto.rating,
        comment: updated.oldValue,
        ratedAt: updated.createdAt,
      };
    }

    const created = await prisma.auditLog.create({
      data: {
        ticketId,
        actorId: currentUser.id,
        action: 'csat_rated',
        fieldChanged: 'csat',
        oldValue: dto.comment?.trim() || null,
        newValue: String(dto.rating),
      },
    });

    return {
      rating: dto.rating,
      comment: created.oldValue,
      ratedAt: created.createdAt,
    };
  }
}

export const attachmentService = new AttachmentService();

