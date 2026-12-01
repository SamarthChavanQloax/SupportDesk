export interface CannedResponse {
  id: string;
  label: string;
  body: string;
}

export const CANNED_RESPONSES: CannedResponse[] = [
  {
    id: 'request-logs',
    label: 'Request Screenshots / Error Logs',
    body: 'Thank you for reaching out! To help us investigate this quickly, could you please attach a screenshot of the error or share any console/network logs using the Attachments upload button on this ticket?',
  },
  {
    id: 'password-reset',
    label: 'Password Reset Steps',
    body: 'We have verified your account details. You can update your password anytime from the Profile & Security page in the sidebar. If you are still locked out, please let us know and an administrator will assist right away.',
  },
  {
    id: 'refund-initiated',
    label: 'Duplicate Charge / Refund Initiated',
    body: 'We apologize for the duplicate charge on your account. We have verified the transaction and initiated a full refund to your original payment method. Please allow 3–5 business days for the credit to appear on your statement.',
  },
  {
    id: 'escalated-eng',
    label: 'Escalated to Engineering',
    body: 'Thank you for your patience. We have reproduced the issue and escalated this ticket to our engineering team for deeper investigation. We will update you as soon as a fix is deployed.',
  },
  {
    id: 'closing-confirm',
    label: 'Resolved — Confirm & Close',
    body: 'We believe this issue is now resolved. Please let us know if everything looks good on your end, or feel free to click "Reopen Ticket" if you need any further assistance.',
  },
];

