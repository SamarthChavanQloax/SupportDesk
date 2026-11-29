import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPage } from '../AdminPage';
import * as usersApi from '../../features/users/api/users.api';
import * as authLib from '../../lib/auth';

vi.mock('../../features/users/api/users.api');
vi.mock('../../lib/auth', async () => {
  const actual = await vi.importActual<typeof import('../../lib/auth')>('../../lib/auth');
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

function renderAdmin() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('AdminPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks non-admin users with a 403 access required message', () => {
    vi.mocked(authLib.useAuth).mockReturnValue({
      user: { id: 1, name: 'Alice', email: 'alice@example.com', role: 'customer' },
      accessToken: 'tok',
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      updateSessionUser: vi.fn(),
    });

    renderAdmin();
    expect(screen.getByText(/403 — Admin Access Required/i)).toBeInTheDocument();
  });

  it('renders user management table for admin users', async () => {
    vi.mocked(authLib.useAuth).mockReturnValue({
      user: { id: 6, name: 'System Admin', email: 'admin@supportdesk.internal', role: 'admin' },
      accessToken: 'tok',
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      updateSessionUser: vi.fn(),
    });
    vi.mocked(usersApi.fetchUsers).mockResolvedValue({
      users: [
        {
          id: 4,
          name: 'Dave Wilson',
          email: 'dave.agent@example.com',
          role: 'agent',
          isActive: true,
          createdAt: '2026-11-20T00:00:00Z',
          updatedAt: '2026-11-20T00:00:00Z',
          _count: { createdTickets: 0, assignedTickets: 4 },
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    renderAdmin();

    await waitFor(() => {
      expect(screen.getByText('Dave Wilson')).toBeInTheDocument();
      expect(screen.getByText('dave.agent@example.com')).toBeInTheDocument();
      expect(screen.getByText('Suspend')).toBeInTheDocument();
    });
  });
});

