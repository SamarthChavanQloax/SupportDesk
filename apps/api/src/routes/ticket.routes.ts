import { Router } from 'express';
import {
  getTickets,
  getTicketById,
  createTicket,
  updateTicket,
  deleteTicket,
  listTags,
  addTagToTicket,
  removeTagFromTicket,
  bulkUpdateTickets,
} from '../controllers/ticket.controller';
import {
  getComments,
  createComment,
} from '../controllers/comment.controller';
import {
  suggestReply,
  categorizeTicket,
} from '../controllers/ai.controller';
import { attachmentController } from '../controllers/attachment.controller';
import { aiPerUserRateLimiter } from '../ai/guardrails/rate-limiter';
import {
  attachmentIdParamSchema,
  createAttachmentSchema,
  rateTicketSchema,
} from '../validations/attachment.validation';
import {
  validateParams,
  validateQuery,
  validateBody,
} from '../middlewares/validate.middleware';
import {
  ticketIdParamSchema,
  ticketQuerySchema,
  createTicketSchema,
  updateTicketSchema,
  ticketTagBodySchema,
  ticketTagParamsSchema,
  bulkTicketActionSchema,
} from '../validations/ticket.validation';
import { createCommentSchema } from '../validations/comment.validation';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';

const router = Router();

// All ticket endpoints require valid authentication
router.use(requireAuth);

// Customer, Agent, and Admin can list tickets (service scopes customer to own tickets only)
router.get('/', requireRole('customer', 'agent', 'admin'), validateQuery(ticketQuerySchema), getTickets);

// Tags directory & Bulk Actions (must be registered before /:id)
router.get('/tags', requireRole('customer', 'agent', 'admin'), listTags);
router.post('/bulk', requireRole('agent', 'admin'), validateBody(bulkTicketActionSchema), bulkUpdateTickets);

// Customer, Agent, and Admin can read a ticket by ID (service enforces customer ownership)
router.get('/:id', requireRole('customer', 'agent', 'admin'), validateParams(ticketIdParamSchema), getTicketById);

// Customer, Agent, and Admin can create a ticket
router.post('/', requireRole('customer', 'agent', 'admin'), validateBody(createTicketSchema), createTicket);

// Customer, Agent, and Admin can update a ticket (service enforces customer ownership)
router.patch(
  '/:id',
  requireRole('customer', 'agent', 'admin'),
  validateParams(ticketIdParamSchema),
  validateBody(updateTicketSchema),
  updateTicket
);

// Privileged route: Only Agent and Admin can soft-delete tickets (Customers receive 403 Forbidden)
router.delete('/:id', requireRole('agent', 'admin'), validateParams(ticketIdParamSchema), deleteTicket);

// Comments endpoints: list and create comments on a ticket
router.get(
  '/:id/comments',
  requireRole('customer', 'agent', 'admin'),
  validateParams(ticketIdParamSchema),
  getComments
);

router.post(
  '/:id/comments',
  requireRole('customer', 'agent', 'admin'),
  validateParams(ticketIdParamSchema),
  validateBody(createCommentSchema),
  createComment
);

// AI Feature 1: Streamed Suggest Reply (Agent & Admin only, per-user rate limited)
router.get(
  '/:id/ai/suggest-reply',
  aiPerUserRateLimiter,
  requireRole('agent', 'admin'),
  validateParams(ticketIdParamSchema),
  suggestReply
);

router.post(
  '/:id/ai/suggest-reply',
  aiPerUserRateLimiter,
  requireRole('agent', 'admin'),
  validateParams(ticketIdParamSchema),
  suggestReply
);

// AI Feature 2: Auto-categorize + Priority (Agent & Admin only, per-user rate limited)
// 1) For an existing ticket by ID
router.post(
  '/:id/ai/categorize',
  aiPerUserRateLimiter,
  requireRole('agent', 'admin'),
  validateParams(ticketIdParamSchema),
  categorizeTicket
);

// 2) For draft tickets (e.g. create ticket form) passing title and description in body
router.post(
  '/ai/categorize',
  aiPerUserRateLimiter,
  requireRole('agent', 'admin'),
  categorizeTicket
);

// Attachments & Customer Satisfaction (CSAT)
router.post(
  '/:id/attachments',
  requireRole('customer', 'agent', 'admin'),
  validateParams(ticketIdParamSchema),
  validateBody(createAttachmentSchema),
  attachmentController.upload
);

router.get(
  '/:id/attachments/:attachmentId/download',
  requireRole('customer', 'agent', 'admin'),
  validateParams(attachmentIdParamSchema),
  attachmentController.download
);

router.delete(
  '/:id/attachments/:attachmentId',
  requireRole('customer', 'agent', 'admin'),
  validateParams(attachmentIdParamSchema),
  attachmentController.remove
);

router.post(
  '/:id/rating',
  requireRole('customer', 'agent', 'admin'),
  validateParams(ticketIdParamSchema),
  validateBody(rateTicketSchema),
  attachmentController.rateTicket
);

router.post(
  '/:id/tags',
  requireRole('agent', 'admin'),
  validateParams(ticketIdParamSchema),
  validateBody(ticketTagBodySchema),
  addTagToTicket
);

router.delete(
  '/:id/tags/:tagId',
  requireRole('agent', 'admin'),
  validateParams(ticketTagParamsSchema),
  removeTagFromTicket
);

export { router as ticketRouter };
export default router;
