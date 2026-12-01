import type { TicketStatus } from '../api/tickets.api';
import type { UserRole } from '../../../lib/auth';

interface SlaBadgeProps {
  slaDueTime?: string | null;
  status: TicketStatus;
  role?: UserRole;
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

/**
 * Renders a role-appropriate SLA indicator:
 * - Customers see friendly expected response guidance ("Expected response in ~4h")
 * - Agents/Admins see SLA countdowns & overdue breach warnings
 */
export function SlaBadge({ slaDueTime, status, role }: SlaBadgeProps) {
  if (!slaDueTime) return null;

  if (status === 'resolved' || status === 'closed') {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        SLA Met
      </span>
    );
  }

  const diffMs = new Date(slaDueTime).getTime() - Date.now();
  const isBreached = diffMs <= 0;
  const isUrgent = !isBreached && diffMs <= 60 * 60 * 1000;

  if (role === 'customer') {
    if (isBreached) {
      return (
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          Response overdue — prioritized
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
        Expected response in ~{formatDuration(diffMs)}
      </span>
    );
  }

  if (isBreached) {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
        SLA Breached ({formatDuration(Math.abs(diffMs))} ago)
      </span>
    );
  }

  if (isUrgent) {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
        Due in {formatDuration(diffMs)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      On Track ({formatDuration(diffMs)} left)
    </span>
  );
}

