import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { Button } from '../components/ui';
import {
  PriorityBadge,
  StatusBadge,
} from '../features/tickets/components/StatusBadge';
import {
  fetchDashboardStats,
  type DashboardTicketItem,
} from '../features/dashboard/api/dashboard.api';
import { useAuth } from '../lib/auth';

function StatCard({
  label,
  value,
  sublabel,
  accent = 'slate',
}: {
  label: string;
  value: number | string;
  sublabel?: string;
  accent?: 'slate' | 'blue' | 'amber' | 'teal' | 'rose';
}) {
  const accentStyles: Record<string, string> = {
    slate: 'border-slate-200 bg-white text-slate-900',
    blue: 'border-blue-200 bg-blue-50/40 text-blue-950',
    amber: 'border-amber-200 bg-amber-50/50 text-amber-950',
    teal: 'border-teal-200 bg-teal-50/40 text-teal-950',
    rose: 'border-rose-200 bg-rose-50/50 text-rose-950',
  };

  return (
    <div className={`rounded-xl border p-5 shadow-xs ${accentStyles[accent]}`}>
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </p>
      <p className="mt-2 text-3xl font-bold tracking-tight">{value}</p>
      {sublabel ? (
        <p className="mt-1 text-xs text-slate-500">{sublabel}</p>
      ) : null}
    </div>
  );
}

function TicketQuickList({
  title,
  emptyText,
  tickets,
}: {
  title: string;
  emptyText: string;
  tickets: DashboardTicketItem[];
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 className="text-sm font-bold text-[#172B4D]">{title}</h2>
        <Link
          to="/tickets"
          className="text-xs font-semibold text-[#2563EB] hover:underline"
        >
          View all &rarr;
        </Link>
      </div>
      {tickets.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link
                to={`/tickets/${t.id}`}
                className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0D9488]">
                      {t.reference}
                    </span>
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-slate-900">
                    {t.title}
                  </p>
                </div>
                <div className="shrink-0 text-xs text-slate-500">
                  {t.category ? (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {t.category}
                    </span>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', 'stats', user?.id, user?.role],
    queryFn: fetchDashboardStats,
  });

  const isCustomer = user?.role === 'customer';
  const isAgent = user?.role === 'agent';
  const isAdmin = user?.role === 'admin';

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Dynamic Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172B4D]">
              Welcome back, {user?.name ?? 'User'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isCustomer
                ? 'Track your support requests, reply to agent updates, or open a new ticket.'
                : isAdmin
                  ? 'System-wide operations, agent workload, user activity, and audit oversight.'
                  : 'Monitor incoming tickets, manage your assigned queue, and triage issues with AI.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/tickets/new">
              <Button variant="primary" size="md">
                + New Ticket
              </Button>
            </Link>
            {isAdmin ? (
              <Link to="/admin">
                <Button variant="outline" size="md">
                  Admin Console
                </Button>
              </Link>
            ) : null}
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
          >
            <span>
              {(error as Error)?.message || 'Failed to load dashboard metrics.'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : data ? (
          <>
            {/* Role-Specific KPI Row */}
            {isCustomer ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="My Total Tickets"
                  value={data.summary.totalTickets}
                  sublabel="All requests submitted"
                />
                <StatCard
                  label="Open & In Progress"
                  value={data.summary.openTickets + data.summary.inProgressTickets}
                  sublabel="Being reviewed by support"
                  accent="blue"
                />
                <StatCard
                  label="Waiting on Your Reply"
                  value={data.summary.waitingOnCustomerTickets}
                  sublabel="Needs your response"
                  accent="amber"
                />
                <StatCard
                  label="Resolved & Closed"
                  value={data.summary.resolvedTickets + data.summary.closedTickets}
                  sublabel="Completed requests"
                  accent="teal"
                />
              </div>
            ) : isAgent ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Assigned to Me"
                  value={data.summary.assignedToMeCount}
                  sublabel="Active tickets in your queue"
                  accent="blue"
                />
                <StatCard
                  label="Unassigned Queue"
                  value={data.summary.unassignedCount}
                  sublabel="Waiting for agent pickup"
                  accent="amber"
                />
                <StatCard
                  label="Critical (P1 & P2)"
                  value={data.summary.criticalActiveCount}
                  sublabel="High-urgency active issues"
                  accent="rose"
                />
                <StatCard
                  label="Resolved & Closed"
                  value={data.summary.resolvedTickets + data.summary.closedTickets}
                  sublabel={`Out of ${data.summary.totalTickets} total`}
                  accent="teal"
                />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Total System Tickets"
                  value={data.summary.totalTickets}
                  sublabel={`${data.summary.openTickets + data.summary.inProgressTickets} active`}
                  accent="blue"
                />
                <StatCard
                  label="Unassigned / Critical"
                  value={`${data.summary.unassignedCount} / ${data.summary.criticalActiveCount}`}
                  sublabel="Unassigned vs P1-P2 active"
                  accent="rose"
                />
                <StatCard
                  label="Total Users"
                  value={data.admin?.userStats.totalUsers ?? 0}
                  sublabel={`${data.admin?.userStats.activeUsers ?? 0} active accounts`}
                  accent="teal"
                />
                <StatCard
                  label="Resolution Rate"
                  value={
                    data.summary.totalTickets > 0
                      ? `${Math.round(
                          ((data.summary.resolvedTickets + data.summary.closedTickets) /
                            data.summary.totalTickets) *
                            100
                        )}%`
                      : '0%'
                  }
                  sublabel={`${data.summary.resolvedTickets + data.summary.closedTickets} resolved`}
                />
              </div>
            )}

            {/* Category & Priority Distribution */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-sm font-bold text-[#172B4D]">
                  Tickets by Priority
                </h2>
                <div className="mt-4 space-y-3">
                  {(['P1', 'P2', 'P3', 'P4'] as const).map((pri) => {
                    const count = data.byPriority[pri] ?? 0;
                    const pct =
                      data.summary.totalTickets > 0
                        ? Math.round((count / data.summary.totalTickets) * 100)
                        : 0;
                    return (
                      <div key={pri} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <PriorityBadge priority={pri} />
                          <span className="font-semibold text-slate-700">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#2563EB] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-sm font-bold text-[#172B4D]">
                  Tickets by Category
                </h2>
                {data.byCategory.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">No ticket data yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.byCategory.slice(0, 5).map((cat) => {
                      const pct =
                        data.summary.totalTickets > 0
                          ? Math.round((cat.count / data.summary.totalTickets) * 100)
                          : 0;
                      return (
                        <div key={cat.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">
                              {cat.category}
                            </span>
                            <span className="text-slate-600">
                              {cat.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#0D9488] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Role-Specific Action Lists */}
            {isCustomer ? (
              <div className="grid gap-6 lg:grid-cols-2">
                <TicketQuickList
                  title="Waiting on Your Reply"
                  emptyText="No tickets are waiting for your response right now."
                  tickets={data.waitingOnMeTickets}
                />
                <TicketQuickList
                  title="Your Recent Tickets"
                  emptyText="You have not submitted any tickets yet."
                  tickets={data.recentTickets}
                />
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                <TicketQuickList
                  title="Assigned to Me (Active)"
                  emptyText="You have no active assigned tickets."
                  tickets={data.myAssignedTickets}
                />
                <TicketQuickList
                  title="Unassigned Queue (Needs Pickup)"
                  emptyText="All active tickets are currently assigned!"
                  tickets={data.unassignedTickets}
                />
              </div>
            )}

            {/* Admin-Only Panels: Agent Workload & Recent Audit Logs */}
            {isAdmin && data.admin ? (
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <h2 className="text-sm font-bold text-[#172B4D]">
                      Staff Workload Overview
                    </h2>
                    <Link
                      to="/admin"
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Manage Users &rarr;
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {data.admin.agentWorkload.map((agent) => (
                      <div
                        key={agent.id}
                        className="flex items-center justify-between px-5 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{agent.name}</p>
                          <p className="text-xs text-slate-500">
                            {agent.email} &bull;{' '}
                            <span className="capitalize">{agent.role}</span>
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                          {agent.activeAssignedCount} active
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
                  <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="text-sm font-bold text-[#172B4D]">
                      Recent System Audit Activity
                    </h2>
                  </div>
                  {data.admin.recentAuditLogs.length === 0 ? (
                    <p className="px-5 py-8 text-center text-sm text-slate-500">
                      No audit events recorded yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {data.admin.recentAuditLogs.slice(0, 6).map((log) => (
                        <li key={log.id} className="px-5 py-3 text-xs">
                          <div className="flex items-center justify-between">
                            <Link
                              to={`/tickets/${log.ticket.id}`}
                              className="font-mono font-semibold text-[#0D9488] hover:underline"
                            >
                              {log.ticket.reference}
                            </Link>
                            <span className="text-slate-400">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-700">
                            <span className="font-semibold">
                              {log.actor?.name ?? 'System'}
                            </span>{' '}
                            {log.action}
                            {log.fieldChanged
                              ? ` (${log.fieldChanged}: ${log.oldValue ?? '—'} → ${log.newValue ?? '—'})`
                              : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </AppLayout>
  );
}

