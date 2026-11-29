import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../DashboardPage';
import * as dashboardApi from '../../features/dashboard/api/dashboard.api';
import * as authLib from '../../lib/auth';

vi.mock('../../features/dashboard/api/dashboard.api');
vi.mock('../../lib/auth', async () => {
  const actual = await vi.importActual<typeof import('../../lib/auth')>('../../lib/auth');
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const baseStats: dashboardApi.DashboardStats = {
  role: 'customer',
  summary: {
    totalTickets: 4,
    openTickets: 1,
    inProgressTickets: 1,
    waitingOnCustomerTickets: 1,
    resolvedTickets: 1,
    closedTickets: 0,
    assignedToMeCount: 2,
    unassignedCount: 1,
    criticalActiveCount: 1,
  },
  byStatus: { open: 1, in_progress: 1, waiting_on_customer: 1, resolved: 1, closed: 0 },
  byPriority: { P1: 1, P2: 1, P3: 2, P4: 0 },
  byCategory: [{ category: 'Billing', count: 3 }],
  recentTickets: [],
  waitingOnMeTickets: [],
  myAssignedTickets: [],
  unassignedTickets: [],
};

describe('DashboardPage (Dynamic Role Views)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders customer-specific KPIs and waiting-on-reply section for customer role', async () => {
    vi.mocked(authLib.useAuth).mockReturnValue({
      user: { id: 1, name: 'Alice Customer', email: 'alice@example.com', role: 'customer' },
      accessToken: 'tok',
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      updateSessionUser: vi.fn(),
    });
    vi.mocked(dashboardApi.fetchDashboardStats).mockResolvedValue(baseStats);

    renderDashboard();

    expect(await screen.findByText('My Total Tickets', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getAllByText('Waiting on Your Reply').length).toBeGreaterThan(0);
    expect(screen.queryByText('Admin Console')).not.toBeInTheDocument();
  });

  it('renders agent workload, admin console link, and audit logs for admin role', async () => {
    vi.mocked(authLib.useAuth).mockReturnValue({
      user: { id: 99, name: 'System Admin', email: 'admin@supportdesk.internal', role: 'admin' },
      accessToken: 'tok',
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      updateSessionUser: vi.fn(),
    });
    vi.mocked(dashboardApi.fetchDashboardStats).mockResolvedValue({
      ...baseStats,
      role: 'admin',
      admin: {
        userStats: {
          totalUsers: 6,
          activeUsers: 6,
          inactiveUsers: 0,
          byRole: { customer: 3, agent: 2, admin: 1 },
        },
        agentWorkload: [
          { id: 4, name: 'Dave Agent', email: 'dave@example.com', role: 'agent', activeAssignedCount: 3 },
        ],
        recentAuditLogs: [],
      },
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Total System Tickets')).toBeInTheDocument();
      expect(screen.getByText('Staff Workload Overview')).toBeInTheDocument();
      expect(screen.getByText('Dave Agent')).toBeInTheDocument();
      expect(screen.getAllByText('Admin Console').length).toBeGreaterThan(0);
    });
  });
});
