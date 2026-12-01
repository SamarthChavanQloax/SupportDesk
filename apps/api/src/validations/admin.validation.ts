import { z } from 'zod';

export const slaPolicySchema = z.object({
  P1: z.coerce.number().int().min(1).max(720),
  P2: z.coerce.number().int().min(1).max(720),
  P3: z.coerce.number().int().min(1).max(720),
  P4: z.coerce.number().int().min(1).max(720),
});

export const createTagSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, 'Tag name must be at least 2 characters')
    .max(30, 'Tag name cannot exceed 30 characters')
    .regex(/^[a-z0-9-_]+$/, 'Tag name may only contain lowercase letters, numbers, - and _'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code (e.g. #2563EB)')
    .optional(),
});

export const tagIdParamSchema = z.object({
  tagId: z.coerce.number().int().positive(),
});

export const exportQuerySchema = z.object({
  type: z.enum(['tickets', 'agents', 'audit']).default('tickets'),
  format: z.enum(['csv', 'json']).default('csv'),
});

export type SlaPolicyDTO = z.infer<typeof slaPolicySchema>;
export type CreateTagDTO = z.infer<typeof createTagSchema>;
export type ExportQueryDTO = z.infer<typeof exportQuerySchema>;

