import { Role } from '@prisma/client';
import { userService } from '../user.service';
import { userRepository } from '../../repositories/user.repository';
import { BadRequestError, ConflictError, NotFoundError } from '../../errors/app.error';

jest.mock('../../repositories/user.repository', () => ({
  Role: {
    customer: 'customer',
    agent: 'agent',
    admin: 'admin',
  },
  userRepository: {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findAgents: jest.fn(),
  },
}));

describe('UserService (Admin User Management)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prevents creating a user with an already-registered email', async () => {
    (userRepository.findByEmail as jest.Mock).mockResolvedValue({
      id: 1,
      email: 'alice.customer@example.com',
    });

    await expect(
      userService.createUser({
        name: 'Alice Clone',
        email: 'ALICE.CUSTOMER@example.com',
        password: 'Password123!',
        role: Role.customer,
      })
    ).rejects.toThrow(ConflictError);
  });

  it('prevents an admin from deactivating their own account', async () => {
    (userRepository.findById as jest.Mock).mockResolvedValue({
      id: 99,
      email: 'admin@supportdesk.internal',
      role: Role.admin,
      isActive: true,
    });

    await expect(
      userService.updateUser(99, 99, { isActive: false })
    ).rejects.toThrow(BadRequestError);
  });

  it('prevents an admin from downgrading their own role', async () => {
    (userRepository.findById as jest.Mock).mockResolvedValue({
      id: 99,
      email: 'admin@supportdesk.internal',
      role: Role.admin,
      isActive: true,
    });

    await expect(
      userService.updateUser(99, 99, { role: Role.agent })
    ).rejects.toThrow(BadRequestError);
  });

  it('throws NotFoundError when updating a non-existent user', async () => {
    (userRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(
      userService.updateUser(99, 404, { isActive: false })
    ).rejects.toThrow(NotFoundError);
  });

  it('updates another user role and active status cleanly', async () => {
    (userRepository.findById as jest.Mock).mockResolvedValue({
      id: 5,
      name: 'Bob Smith',
      email: 'bob@example.com',
      role: Role.customer,
      isActive: true,
    });
    (userRepository.update as jest.Mock).mockResolvedValue({
      id: 5,
      name: 'Bob Smith',
      email: 'bob@example.com',
      role: Role.agent,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const updated = await userService.updateUser(99, 5, { role: Role.agent });
    expect(updated.role).toBe(Role.agent);
    expect(userRepository.update).toHaveBeenCalledWith(5, { role: Role.agent });
  });
});

