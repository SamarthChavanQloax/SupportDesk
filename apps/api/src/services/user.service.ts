import bcrypt from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '../repositories/prisma.client';
import { userRepository } from '../repositories/user.repository';
import { BadRequestError, ConflictError, NotFoundError } from '../errors/app.error';
import {
  AdminCreateUserDTO,
  AdminUpdateUserDTO,
  UserQueryDTO,
} from '../validations/user.validation';

export interface SafeUserRow {
  id: number;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    createdTickets: number;
    assignedTickets: number;
  };
}

export class UserService {
  private readonly saltRounds = 10;

  async listAgents() {
    return userRepository.findAgents();
  }

  async listUsers(query: UserQueryDTO) {
    const where: Prisma.UserWhereInput = {};
    if (query.role) {
      where.role = query.role;
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 20;
    const skip = (page - 1) * limit;

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              createdTickets: true,
              assignedTickets: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      users,
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async createUser(dto: AdminCreateUserDTO): Promise<SafeUserRow> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictError(`User with email '${normalizedEmail}' already exists`);
    }

    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);
    const created = await userRepository.create({
      name: dto.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: dto.role,
    });

    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      isActive: created.isActive,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  async updateUser(
    adminId: number,
    targetUserId: number,
    dto: AdminUpdateUserDTO
  ): Promise<SafeUserRow> {
    const target = await userRepository.findById(targetUserId);
    if (!target) {
      throw new NotFoundError(`User with ID ${targetUserId} not found`);
    }

    // Prevent admins from locking themselves out or demoting themselves accidentally
    if (adminId === targetUserId) {
      if (dto.isActive === false) {
        throw new BadRequestError('You cannot deactivate your own admin account.');
      }
      if (dto.role && dto.role !== Role.admin) {
        throw new BadRequestError('You cannot downgrade your own admin role.');
      }
    }

    const updated = await userRepository.update(targetUserId, {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.role !== undefined ? { role: dto.role } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    });

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async resetUserPassword(targetUserId: number, newPassword: string): Promise<{ message: string }> {
    const target = await userRepository.findById(targetUserId);
    if (!target) {
      throw new NotFoundError(`User with ID ${targetUserId} not found`);
    }
    const passwordHash = await bcrypt.hash(newPassword, this.saltRounds);
    await userRepository.update(targetUserId, { passwordHash });
    return { message: `Password reset successfully for ${target.email}` };
  }
}

export const userService = new UserService();

