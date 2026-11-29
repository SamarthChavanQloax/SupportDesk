import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { Button, Input, Modal, Select } from '../components/ui';
import {
  adminResetUserPassword,
  createTag,
  createUser,
  deleteTag,
  downloadAdminExport,
  fetchAiUsage,
  fetchDeletedTickets,
  fetchSlaPolicy,
  fetchUsers,
  restoreDeletedTicket,
  updateSlaPolicy,
  updateUser,
  type ManagedUser,
  type SlaPolicy,
} from '../features/users/api/users.api';
import { fetchTags, type TagItem } from '../features/tickets/api/tickets.api';
import { useAuth, type UserRole } from '../lib/auth';

type AdminTab = 'users' | 'sla-tags' | 'ai-usage' | 'deleted' | 'exports';

export function AdminPage() {
  const { user: currentUser, accessToken } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = currentUser?.role === 'admin';

  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<string>('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPw, setResetPw] = useState('');

  // Create user form state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('agent');

  // SLA & Tag state
  const [slaForm, setSlaForm] = useState<SlaPolicy | null>(null);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#2563EB');

  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'users', { search, roleFilter, activeFilter }],
    queryFn: () =>
      fetchUsers({
        search: search || undefined,
        role: (roleFilter as UserRole) || undefined,
        isActive: (activeFilter as 'true' | 'false') || undefined,
      }),
    enabled: isAdmin,
  });

  const { data: slaPolicy } = useQuery({
    queryKey: ['admin', 'sla-policy'],
    queryFn: fetchSlaPolicy,
    enabled: isAdmin && activeTab === 'sla-tags',
  });

  const { data: tags = [], refetch: refetchTags } = useQuery<TagItem[]>({
    queryKey: ['tickets', 'tags'],
    queryFn: fetchTags,
    enabled: isAdmin && activeTab === 'sla-tags',
  });

  const { data: aiUsage, refetch: refetchAiUsage } = useQuery({
    queryKey: ['admin', 'ai-usage'],
    queryFn: fetchAiUsage,
    enabled: isAdmin && activeTab === 'ai-usage',
  });

  const { data: deletedTickets = [], refetch: refetchDeleted } = useQuery({
    queryKey: ['admin', 'deleted-tickets'],
    queryFn: fetchDeletedTickets,
    enabled: isAdmin && activeTab === 'deleted',
  });

  const createMutation = useMutation({
    mutationFn: createUser,
    onSuccess: (created) => {
      setActionError(null);
      setActionMessage(`Created user ${created.name} (${created.role}).`);
      setIsCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('agent');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: any) => {
      setActionError(err?.message || 'Failed to create user.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: { role?: UserRole; isActive?: boolean } }) =>
      updateUser(id, payload),
    onSuccess: (updated) => {
      setActionError(null);
      setActionMessage(
        `Updated ${updated.name}: role=${updated.role}, status=${updated.isActive ? 'Active' : 'Suspended'}.`
      );
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: any) => {
      setActionError(err?.message || 'Failed to update user.');
    },
  });

  const resetPwMutation = useMutation({
    mutationFn: ({ id, pw }: { id: number; pw: string }) =>
      adminResetUserPassword(id, pw),
    onSuccess: (res) => {
      setActionError(null);
      setActionMessage(res.message);
      setResetTarget(null);
      setResetPw('');
    },
    onError: (err: any) => {
      setActionError(err?.message || 'Failed to reset password.');
    },
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    createMutation.mutate({
      name: newName,
      email: newEmail,
      password: newPassword,
      role: newRole,
    });
  };

  if (!isAdmin) {
    return (
      <AppLayout>
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-900"
        >
          <h1 className="text-lg font-bold">403 — Admin Access Required</h1>
          <p className="mt-1 text-sm">
            Only administrators can access the User Management & System Console.
          </p>
        </div>
      </AppLayout>
    );
  }

  const users: ManagedUser[] = data?.users ?? [];
  const effectiveSla = slaForm ?? slaPolicy ?? { P1: 1, P2: 4, P3: 24, P4: 72 };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172B4D]">
              Admin Console
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage users, SLA policies, tags, AI cost monitoring, deleted ticket recovery, and exports.
            </p>
          </div>
          {activeTab === 'users' ? (
            <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
              + Create User
            </Button>
          ) : null}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'users', label: 'Users & Roles' },
            { id: 'sla-tags', label: 'SLA & Tags' },
            { id: 'ai-usage', label: 'AI Usage & Cost' },
            { id: 'deleted', label: 'Deleted Tickets' },
            { id: 'exports', label: 'Reports Export' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActionError(null);
                setActionMessage(null);
                setActiveTab(tab.id as AdminTab);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-[#172B4D] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {actionMessage ? (
          <div
            role="status"
            className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
          >
            {actionMessage}
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
          >
            {actionError}
          </div>
        ) : null}

        {/* TAB 1: USERS & ROLES */}
        {activeTab === 'users' ? (
          <>
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
              <Input
                label="Search users"
                placeholder="Name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="">All Roles</option>
                <option value="customer">Customer</option>
                <option value="agent">Agent</option>
                <option value="admin">Admin</option>
              </Select>
              <Select
                label="Account status"
                value={activeFilter}
                onChange={(e) => setActiveFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="true">Active Only</option>
                <option value="false">Suspended Only</option>
              </Select>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              {isLoading ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Loading users...
                </div>
              ) : isError ? (
                <div className="flex items-center justify-between p-6 text-sm text-rose-700">
                  <span>{(error as Error)?.message || 'Failed to load users.'}</span>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </div>
              ) : users.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No users match the selected filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-5 py-3.5">User</th>
                        <th className="px-5 py-3.5">Role</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5">Tickets</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => {
                        const isSelf = u.id === currentUser?.id;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-slate-900">
                                {u.name}{' '}
                                {isSelf ? (
                                  <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                    YOU
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-xs text-slate-500">{u.email}</p>
                            </td>
                            <td className="px-5 py-3.5">
                              <select
                                aria-label={`Role for ${u.name}`}
                                disabled={isSelf || updateMutation.isPending}
                                value={u.role}
                                onChange={(e) =>
                                  updateMutation.mutate({
                                    id: u.id,
                                    payload: { role: e.target.value as UserRole },
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold capitalize text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                              >
                                <option value="customer">Customer</option>
                                <option value="agent">Agent</option>
                                <option value="admin">Admin</option>
                              </select>
                            </td>
                            <td className="px-5 py-3.5">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  u.isActive
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {u.isActive ? 'Active' : 'Suspended'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-600">
                              <div>Created: {u._count?.createdTickets ?? 0}</div>
                              <div>Assigned: {u._count?.assignedTickets ?? 0}</div>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setResetTarget(u);
                                    setResetPw('');
                                  }}
                                >
                                  Reset PW
                                </Button>
                                <Button
                                  variant={u.isActive ? 'outline' : 'primary'}
                                  size="sm"
                                  disabled={isSelf || updateMutation.isPending}
                                  onClick={() =>
                                    updateMutation.mutate({
                                      id: u.id,
                                      payload: { isActive: !u.isActive },
                                    })
                                  }
                                >
                                  {u.isActive ? 'Suspend' : 'Activate'}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}

        {/* TAB 2: SLA POLICY & TAGS */}
        {activeTab === 'sla-tags' ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-[#172B4D]">
                SLA Target Hours by Priority
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                New tickets automatically calculate their SLA due time using these hour targets.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setActionError(null);
                  try {
                    const saved = await updateSlaPolicy(effectiveSla);
                    setSlaForm(saved);
                    setActionMessage('SLA policy targets updated successfully.');
                  } catch (err: any) {
                    setActionError(err?.message || 'Failed to update SLA policy.');
                  }
                }}
                className="mt-4 grid grid-cols-2 gap-4"
              >
                {(['P1', 'P2', 'P3', 'P4'] as const).map((pri) => (
                  <Input
                    key={pri}
                    label={`${pri} Target (Hours)`}
                    type="number"
                    min={1}
                    max={720}
                    value={effectiveSla[pri]}
                    onChange={(e) =>
                      setSlaForm({
                        ...effectiveSla,
                        [pri]: Number(e.target.value) || 1,
                      })
                    }
                  />
                ))}
                <div className="col-span-2 flex justify-end pt-2">
                  <Button type="submit" variant="primary" size="sm">
                    Save SLA Policy
                  </Button>
                </div>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-[#172B4D]">
                Ticket Tags Directory
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setActionError(null);
                  try {
                    await createTag(newTagName, newTagColor);
                    setNewTagName('');
                    setActionMessage('Tag created.');
                    await refetchTags();
                  } catch (err: any) {
                    setActionError(err?.message || 'Failed to create tag.');
                  }
                }}
                className="mt-4 flex flex-wrap items-end gap-2"
              >
                <div className="flex-1">
                  <Input
                    label="New Tag Name"
                    placeholder="e.g. vip-account"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Color
                  </label>
                  <input
                    type="color"
                    value={newTagColor}
                    onChange={(e) => setNewTagColor(e.target.value)}
                    className="mt-1 h-9 w-12 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm">
                  + Add Tag
                </Button>
              </form>

              <ul className="mt-4 flex flex-wrap gap-2">
                {tags.map((t) => (
                  <li
                    key={t.id}
                    style={{ borderColor: t.color ?? '#CBD5E1', color: t.color ?? '#334155' }}
                    className="inline-flex items-center gap-1.5 rounded-full border bg-slate-50 px-3 py-1 text-xs font-semibold"
                  >
                    #{t.name}
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteTag(t.id);
                        await refetchTags();
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      &times;
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : null}

        {/* TAB 3: AI USAGE & COST MONITORING */}
        {activeTab === 'ai-usage' ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => refetchAiUsage()}>
                Refresh Metrics
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold text-slate-500 uppercase">Total AI Calls</p>
                <p className="mt-1 text-2xl font-bold text-[#172B4D]">{aiUsage?.totalRequests ?? 0}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold text-slate-500 uppercase">Total Tokens</p>
                <p className="mt-1 text-2xl font-bold text-[#172B4D]">{aiUsage?.totalTokens ?? 0}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold text-slate-500 uppercase">Estimated Cost</p>
                <p className="mt-1 text-2xl font-bold text-teal-700">
                  ${(aiUsage?.totalCostUsd ?? 0).toFixed(6)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold text-slate-500 uppercase">Fallback / Error Rate</p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {aiUsage?.fallbackRatePercent ?? 0}%
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Feature</th>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Tokens</th>
                    <th className="px-4 py-3">Cost</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aiUsage?.recentLogs.length ? (
                    aiUsage.recentLogs.map((log, i) => (
                      <tr key={i}>
                        <td className="px-4 py-2.5 text-slate-500">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{log.feature}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">{log.model}</td>
                        <td className="px-4 py-2.5">{log.totalTokens}</td>
                        <td className="px-4 py-2.5">${log.estimatedCostUsd.toFixed(6)}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              log.success
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {log.success ? 'OK' : 'Fallback'}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        No AI requests recorded in this server session yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* TAB 4: SOFT-DELETED TICKETS RECOVERY */}
        {activeTab === 'deleted' ? (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {deletedTickets.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No soft-deleted tickets found.
              </p>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-5 py-3">Title</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">Deleted At</th>
                    <th className="px-5 py-3 text-right">Recovery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deletedTickets.map((t) => (
                    <tr key={t.id}>
                      <td className="px-5 py-3 font-mono text-xs font-bold text-teal-700">
                        {t.reference}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900">{t.title}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {t.customer?.name ?? '—'}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">
                        {new Date(t.deletedAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={async () => {
                            await restoreDeletedTicket(t.id);
                            setActionMessage(`Restored ticket ${t.reference}.`);
                            await refetchDeleted();
                            queryClient.invalidateQueries({ queryKey: ['tickets'] });
                          }}
                        >
                          Restore Ticket
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : null}

        {/* TAB 5: CSV / JSON REPORT EXPORTS */}
        {activeTab === 'exports' ? (
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                type: 'tickets' as const,
                title: 'All Tickets Report',
                desc: 'Export ticket references, status, priority, SLA due times, customer, and assignee.',
              },
              {
                type: 'agents' as const,
                title: 'Agent Performance Metrics',
                desc: 'Export total assigned, active queue, and resolved/closed counts per agent.',
              },
              {
                type: 'audit' as const,
                title: 'System Audit Logs',
                desc: 'Export chronological ticket status, assignment, tag, and CSAT audit trail.',
              },
            ].map((item) => (
              <div
                key={item.type}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <h3 className="text-sm font-bold text-[#172B4D]">{item.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{item.desc}</p>
                </div>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => downloadAdminExport(item.type, 'csv', accessToken)}
                  >
                    Download CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => downloadAdminExport(item.type, 'json', accessToken)}
                  >
                    JSON
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Create User Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New User"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Input
            label="Full Name"
            required
            placeholder="e.g. Sarah Jenkins"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="sarah.agent@example.com"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
          />
          <Input
            label="Initial Password"
            type="password"
            required
            placeholder="Min 8 chars, upper + lower + number"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Select
            label="Assign Role"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
          >
            <option value="customer">Customer</option>
            <option value="agent">Agent</option>
            <option value="admin">Admin</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={createMutation.isPending}
              loadingText="Creating..."
            >
              Create Account
            </Button>
          </div>
        </form>
      </Modal>

      {/* Admin Password Reset Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.name ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!resetTarget) return;
            resetPwMutation.mutate({ id: resetTarget.id, pw: resetPw });
          }}
          className="space-y-4"
        >
          <p className="text-xs text-slate-600">
            Set a new temporary password for <strong>{resetTarget?.email}</strong>.
          </p>
          <Input
            label="New Temporary Password"
            type="password"
            required
            placeholder="Min 8 chars, upper + lower + number"
            value={resetPw}
            onChange={(e) => setResetPw(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={resetPwMutation.isPending}
              loadingText="Resetting..."
            >
              Reset Password
            </Button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
