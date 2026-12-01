import { Router } from 'express';
import { adminController } from '../controllers/admin.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware';
import {
  createTagSchema,
  exportQuerySchema,
  slaPolicySchema,
  tagIdParamSchema,
} from '../validations/admin.validation';
import { ticketIdParamSchema } from '../validations/ticket.validation';

const router = Router();

router.use(requireAuth, requireRole('admin'));

// SLA Policy Configuration
router.get('/sla-policy', adminController.getSlaPolicy);
router.patch('/sla-policy', validateBody(slaPolicySchema), adminController.updateSlaPolicy);

// Tag Management
router.post('/tags', validateBody(createTagSchema), adminController.createTag);
router.delete('/tags/:tagId', validateParams(tagIdParamSchema), adminController.deleteTag);

// AI Usage & Cost Monitoring
router.get('/ai-usage', adminController.getAiUsage);

// Soft-Deleted Tickets Recovery
router.get('/tickets/deleted', adminController.listDeletedTickets);
router.post('/tickets/:id/restore', validateParams(ticketIdParamSchema), adminController.restoreTicket);

// CSV / JSON Report Exports
router.get('/reports/export', validateQuery(exportQuerySchema), adminController.exportReport);

export { router as adminRouter };
export default router;
