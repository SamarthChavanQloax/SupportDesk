import { Request, Response, NextFunction } from 'express';
import { userService } from '../services/user.service';
import { successResponse } from '../utils/response.util';
import { UserQueryDTO } from '../validations/user.validation';

export class UserController {
  async listAgents(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const agents = await userService.listAgents();
      res.status(200).json(successResponse(agents));
    } catch (error) {
      next(error);
    }
  }

  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = (res.locals.validatedQuery ?? req.query) as UserQueryDTO;
      const result = await userService.listUsers(query);
      res.status(200).json(successResponse(result.users, result.meta));
    } catch (error) {
      next(error);
    }
  }

  async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const created = await userService.createUser(req.body);
      res.status(201).json(successResponse(created));
    } catch (error) {
      next(error);
    }
  }

  async updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetId = Number(req.params.id);
      const updated = await userService.updateUser(req.user!.id, targetId, req.body);
      res.status(200).json(successResponse(updated));
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetId = Number(req.params.id);
      const result = await userService.resetUserPassword(targetId, req.body.newPassword);
      res.status(200).json(successResponse(result));
    } catch (error) {
      next(error);
    }
  }
}

export const userController = new UserController();

