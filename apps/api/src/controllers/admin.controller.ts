import { Request, Response, NextFunction } from 'express';
import { adminService } from '../services/admin.service';
import { successResponse } from '../utils/response.util';
import { ExportQueryDTO } from '../validations/admin.validation';

export class AdminController {
  getSlaPolicy(_req: Request, res: Response): void {
    res.status(200).json(successResponse(adminService.getSlaPolicy()));
  }

  updateSlaPolicy(req: Request, res: Response, next: NextFunction): void {
    try {
      const updated = adminService.saveSlaPolicy(req.body);
      res.status(200).json(successResponse(updated));
    } catch (error) {
      next(error);
    }
  }

  async createTag(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tag = await adminService.createTag(req.body);
      res.status(201).json(successResponse(tag));
    } catch (error) {
      next(error);
    }
  }

  async deleteTag(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tagId = Number(req.params.tagId);
      const result = await adminService.deleteTag(tagId);
      res.status(200).json(successResponse(result));
    } catch (error) {
      next(error);
    }
  }

  getAiUsage(_req: Request, res: Response): void {
    res.status(200).json(successResponse(adminService.getAiUsage()));
  }

  async listDeletedTickets(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deleted = await adminService.listDeletedTickets();
      res.status(200).json(successResponse(deleted));
    } catch (error) {
      next(error);
    }
  }

  async restoreTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = Number(req.params.id);
      const restored = await adminService.restoreTicket(ticketId, req.user!.id);
      res.status(200).json(successResponse(restored));
    } catch (error) {
      next(error);
    }
  }

  async exportReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = (res.locals.validatedQuery ?? req.query) as ExportQueryDTO;
      const result = await adminService.exportReport(q.type || 'tickets', q.format || 'csv');
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      res.status(200).send(result.content);
    } catch (error) {
      next(error);
    }
  }
}

export const adminController = new AdminController();

