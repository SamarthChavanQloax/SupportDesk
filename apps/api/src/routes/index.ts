import { Router } from 'express';
import { healthRouter } from './health.routes';
import { ticketRouter } from './ticket.routes';
import { authRouter } from './auth.routes';
import { userRouter } from './user.routes';
import { dashboardRouter } from './dashboard.routes';
import { adminRouter } from './admin.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/tickets', ticketRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/admin', adminRouter);

// Safe, controlled test endpoint for verifying central 500 handler without damaging the database
if (process.env.NODE_ENV !== 'production') {
  apiRouter.get('/test/error', () => {
    throw new Error('Controlled test error for verifying central 500 error handler');
  });
}

export { apiRouter };
