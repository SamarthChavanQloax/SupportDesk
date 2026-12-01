import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware';
import {
  adminCreateUserSchema,
  adminResetPasswordSchema,
  adminUpdateUserSchema,
  userIdParamSchema,
  userQuerySchema,
} from '../validations/user.validation';

const router = Router();

router.use(requireAuth);

// Agents & Admins can fetch active staff directory for ticket assignment
router.get('/agents', requireRole('agent', 'admin'), userController.listAgents);

// Admin-only User Management routes
router.get('/', requireRole('admin'), validateQuery(userQuerySchema), userController.listUsers);
router.post('/', requireRole('admin'), validateBody(adminCreateUserSchema), userController.createUser);
router.patch(
  '/:id',
  requireRole('admin'),
  validateParams(userIdParamSchema),
  validateBody(adminUpdateUserSchema),
  userController.updateUser
);

router.post(
  '/:id/reset-password',
  requireRole('admin'),
  validateParams(userIdParamSchema),
  validateBody(adminResetPasswordSchema),
  userController.resetPassword
);

export { router as userRouter };
export default router;

