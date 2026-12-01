import { z } from 'zod';

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/json',
  'application/pdf',
] as const;

export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB

export const createAttachmentSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, 'File name is required')
    .max(150, 'File name cannot exceed 150 characters'),
  mimeType: z.enum(ALLOWED_ATTACHMENT_MIME_TYPES, {
    message:
      'Unsupported file type. Allowed: PNG, JPEG, WEBP, GIF, TXT, CSV, JSON, PDF.',
  }),
  dataBase64: z.string().min(1, 'File content is required'),
  commentId: z.number().int().positive().optional(),
});

export const attachmentIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  attachmentId: z.coerce.number().int().positive(),
});

export const rateTicketSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export type CreateAttachmentDTO = z.infer<typeof createAttachmentSchema>;
export type RateTicketDTO = z.infer<typeof rateTicketSchema>;

