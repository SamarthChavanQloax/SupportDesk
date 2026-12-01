import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SlaBadge } from '../components/SlaBadge';
import { hasUnreadAgentReply, markTicketViewed } from '../../../lib/unread-replies';

describe('SlaBadge & Unread Reply Indicator', () => {
  it('shows friendly expected response time for customer role', () => {
    const future = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    render(<SlaBadge slaDueTime={future} status="open" role="customer" />);
    expect(screen.getByText(/Expected response in ~2h/i)).toBeInTheDocument();
  });

  it('shows SLA Breached warning for agents when past due', () => {
    const past = new Date(Date.now() - 45 * 60 * 1000).toISOString();
    render(<SlaBadge slaDueTime={past} status="in_progress" role="agent" />);
    expect(screen.getByText(/SLA Breached/i)).toBeInTheDocument();
  });

  it('shows SLA Met when ticket is resolved', () => {
    const past = new Date(Date.now() - 45 * 60 * 1000).toISOString();
    render(<SlaBadge slaDueTime={past} status="resolved" role="customer" />);
    expect(screen.getByText('SLA Met')).toBeInTheDocument();
  });

  it('tracks unread agent replies per user and clears when viewed', () => {
    const replyTime = new Date(Date.now() + 1000).toISOString();
    expect(
      hasUnreadAgentReply(101, { id: 55, lastAgentReplyAt: replyTime })
    ).toBe(true);

    markTicketViewed(101, 55);
    const oldReply = new Date(Date.now() - 5000).toISOString();
    expect(
      hasUnreadAgentReply(101, { id: 55, lastAgentReplyAt: oldReply })
    ).toBe(false);
  });
});

