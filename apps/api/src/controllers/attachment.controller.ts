import { Request, Response, NextFunction } from 'express';
import { attachmentService } from '../services/attachment.service';
import { successResponse } from '../utils/response.util';

export class AttachmentController {
  async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = Number(req.params.id);
      const attachment = await attachmentService.uploadAttachment(
        ticketId,
        req.user!,
        req.body
      );
      res.status(201).json(successResponse(attachment));
    } catch (error) {
      next(error);
    }
  }

  async download(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = Number(req.params.id);
      const attachmentId = Number(req.params.attachmentId);
      const { attachment, absolutePath } =
        await attachmentService.getAttachmentForDownload(
          ticketId,
          attachmentId,
          req.user!
        );
      res.setHeader('Content-Type', attachment.mimeType);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${attachment.fileName}"`
      );
      res.sendFile(absolutePath);
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = Number(req.params.id);
      const attachmentId = Number(req.params.attachmentId);
      const result = await attachmentService.deleteAttachment(
        ticketId,
        attachmentId,
        req.user!
      );
      res.status(200).json(successResponse(result));
    } catch (error) {
      next(error);
    }
  }

  async rateTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = Number(req.params.id);
      const result = await attachmentService.rateTicket(
        ticketId,
        req.user!,
        req.body
      );
      res.status(200).json(successResponse(result));
    } catch (error) {
      next(error);
    }
  }
}

export const attachmentController = new AttachmentController();

