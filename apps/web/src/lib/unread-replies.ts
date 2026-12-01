import type { Ticket } from '../features/tickets/api/tickets.api';

function storageKey(userId: number): string {
  return `supportdesk_ticket_viewed_${userId}`;
}

function readViewedMap(userId: number): Record<string, number> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markTicketViewed(userId: number | undefined, ticketId: number): void {
  if (!userId || !ticketId) return;
  try {
    const map = readViewedMap(userId);
    map[String(ticketId)] = Date.now();
    localStorage.setItem(storageKey(userId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasUnreadAgentReply(
  userId: number | undefined,
  ticket: Pick<Ticket, 'id' | 'lastAgentReplyAt'>
): boolean {
  if (!userId || !ticket.lastAgentReplyAt) return false;
  const replyMs = new Date(ticket.lastAgentReplyAt).getTime();
  if (!Number.isFinite(replyMs)) return false;

  const map = readViewedMap(userId);
  const lastViewedMs = map[String(ticket.id)] ?? 0;
  return replyMs > lastViewedMs;
}

