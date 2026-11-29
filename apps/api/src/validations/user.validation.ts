import { z } from 'zod';

export const userIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid user ID'),
});

export const userQuerySchema = z.object({
  role: z.enum(['customer', 'agent', 'admin']).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminCreateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters long')
    .max(100, 'Name cannot exceed 100 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Invalid email address format'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(100, 'Password cannot exceed 100 characters')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      'Password must contain at least one uppercase letter, one lowercase letter, and one number'
    ),
  role: z.enum(['customer', 'agent', 'admin']),
});

export const adminUpdateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    role: z.enum(['customer', 'agent', 'admin']).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field (name, role, or isActive) must be provided',
  });

export const adminResetPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters long')
    .max(100, 'New password cannot exceed 100 characters')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      'New password must contain at least one uppercase letter, one lowercase letter, and one number'
    ),
});

export type UserQueryDTO = z.infer<typeof userQuerySchema>;
export type AdminCreateUserDTO = z.infer<typeof adminCreateUserSchema>;
export type AdminUpdateUserDTO = z.infer<typeof adminUpdateUserSchema>;
export type AdminResetPasswordDTO = z.infer<typeof adminResetPasswordSchema>;

