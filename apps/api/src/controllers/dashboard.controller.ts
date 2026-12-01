import { Request, Response, NextFunction } from 'express';
import { dashboardService } from '../services/dashboard.service';
import { successResponse } from '../utils/response.util';

export class DashboardController {
  async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await dashboardService.getStats(req.user!);
      res.status(200).json(successResponse(stats));
    } catch (error) {
      next(error);
    }
  }
}

export const dashboardController = new DashboardController();

