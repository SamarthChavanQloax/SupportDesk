import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { validateBody } from '../middlewares/validate.middleware';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validations/auth.validation';
import { loginRateLimiter } from '../middlewares/rate-limit.middleware';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.post('/register', validateBody(registerSchema), authController.register);
router.post('/login', loginRateLimiter, validateBody(loginSchema), authController.login);
router.get('/me', requireAuth, authController.me);
router.patch('/profile', requireAuth, validateBody(updateProfileSchema), authController.updateProfile);
router.patch('/password', requireAuth, validateBody(changePasswordSchema), authController.changePassword);

export { router as authRouter };
export default router;

