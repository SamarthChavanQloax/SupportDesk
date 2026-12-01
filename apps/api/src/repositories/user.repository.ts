import { Role, User } from '@prisma/client';
import { prisma } from './prisma.client';

export { Role, User };

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  role?: Role;
}

export class UserRepository {
  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
  }

  async findById(id: number): Promise<User | null> {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  async create(data: CreateUserData): Promise<User> {
    return prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash: data.passwordHash,
        role: data.role || Role.customer,
        isActive: true,
      },
    });
  }

  async update(
    id: number,
    data: Partial<Pick<User, 'name' | 'role' | 'isActive' | 'passwordHash'>>
  ): Promise<User> {
    return prisma.user.update({
      where: { id },
      data,
    });
  }

  async findAgents(): Promise<Pick<User, 'id' | 'name' | 'email' | 'role'>[]> {
    return prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: [Role.agent, Role.admin] },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
      orderBy: { name: 'asc' },
    });
  }
}

export const userRepository = new UserRepository();

