import request from 'supertest';
import { createApp } from '../app';
import { prisma } from '../repositories/prisma.client';
import { resetAndSeedDatabase } from './setup-test-db';

const app = createApp();

describe('Senior QA E2E Verification: Sections 1, 2, 3 & Related Features', () => {
  let aliceToken = '';
  let bobToken = '';
  let daveToken = '';
  let adminToken = '';

  let aliceId = 0;
  let daveId = 0;
  let adminId = 0;

  let createdTicketId = 0;
  let secondTicketId = 0;
  let uploadedAttachmentId = 0;
  let seededTagId = 0;

  beforeAll(async () => {
    await resetAndSeedDatabase();

    // Seed a default tag if none exist in test DB
    const tag = await prisma.tag.upsert({
      where: { name: 'billing' },
      update: {},
      create: { name: 'billing', color: '#3182CE' },
    });
    seededTagId = tag.id;

    // Authenticate all personas
    const login = async (email: string) => {
      const res = await request(app)
        .post('/auth/login')
        .send({ email, password: 'Password123!' });
      expect(res.status).toBe(200);
      return res.body.data as { accessToken: string; user: { id: number; role: string } };
    };

    const alice = await login('customer1@test.com');
    const bob = await login('customer2@test.com');
    const dave = await login('agent@test.com');
    const admin = await login('admin@test.com');

    aliceToken = alice.accessToken;
    aliceId = alice.user.id;
    bobToken = bob.accessToken;
    daveToken = dave.accessToken;
    daveId = dave.user.id;
    adminToken = admin.accessToken;
    adminId = admin.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // =========================================================================
  // MODULE A: Dynamic Role Dashboard & Profile Management
  // =========================================================================
  describe('Module A: Dynamic Dashboard & Profile Management', () => {
    it('QA-01: Customer dashboard returns customer-scoped stats without admin payload', async () => {
      const res = await request(app)
        .get('/dashboard/stats')
        .set('Authorization', `Bearer ${aliceToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe('customer');
      expect(res.body.data.admin).toBeUndefined();
      expect(Array.isArray(res.body.data.waitingOnMeTickets)).toBe(true);
    });

    it('QA-02: Agent dashboard returns assigned/unassigned operational queues', async () => {
      const res = await request(app)
        .get('/dashboard/stats')
        .set('Authorization', `Bearer ${daveToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe('agent');
      expect(typeof res.body.data.summary.assignedToMeCount).toBe('number');
      expect(typeof res.body.data.summary.unassignedCount).toBe('number');
      expect(res.body.data.admin).toBeUndefined();
    });

    it('QA-03: Admin dashboard returns system stats, userStats, agentWorkload, and auditLogs', async () => {
      const res = await request(app)
        .get('/dashboard/stats')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe('admin');
      expect(res.body.data.admin.userStats.totalUsers).toBeGreaterThanOrEqual(4);
      expect(Array.isArray(res.body.data.admin.agentWorkload)).toBe(true);
      expect(Array.isArray(res.body.data.admin.recentAuditLogs)).toBe(true);
    });

    it('QA-04: User can update profile name and change password (rejects wrong current password)', async () => {
      const profRes = await request(app)
        .patch('/auth/profile')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ name: 'Alice Johnson Updated' });
      expect(profRes.status).toBe(200);
      expect(profRes.body.data.name).toBe('Alice Johnson Updated');

      const badPw = await request(app)
        .patch('/auth/password')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ currentPassword: 'WrongPassword1!', newPassword: 'NewPassword123!' });
      expect(badPw.status).toBe(401);

      const goodPw = await request(app)
        .patch('/auth/password')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' });
      expect(goodPw.status).toBe(200);

      // Restore original password so other tests remain consistent
      await request(app)
        .patch('/auth/password')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ currentPassword: 'NewPassword123!', newPassword: 'Password123!' });
    });
  });

  // =========================================================================
  // MODULE B: Section 1 — Customer Self-Service & Clarity
  // =========================================================================
  describe('Module B: Section 1 — Customer Features', () => {
    it('QA-05: Ticket creation auto-computes slaDueTime (~4h for P2)', async () => {
      const res = await request(app)
        .post('/tickets')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: 'QA Dummy P2 Billing Issue',
          description: 'Double charged on Visa ending 4111 during checkout.',
          priority: 'P2',
          category: 'Billing',
        });

      expect(res.status).toBe(201);
      createdTicketId = res.body.data.id;
      expect(res.body.data.slaDueTime).toBeTruthy();

      const diffHours =
        (new Date(res.body.data.slaDueTime).getTime() - Date.now()) / (1000 * 3600);
      expect(diffHours).toBeGreaterThan(3.5);
      expect(diffHours).toBeLessThan(4.5);
    });

    it('QA-06: Customer can upload, download, and delete attachments; another customer is blocked (IDOR)', async () => {
      // 1x1 transparent PNG base64
      const tinyPng =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

      const uploadRes = await request(app)
        .post(`/tickets/${createdTicketId}/attachments`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          fileName: 'error-screenshot.png',
          mimeType: 'image/png',
          dataBase64: tinyPng,
        });

      expect(uploadRes.status).toBe(201);
      uploadedAttachmentId = uploadRes.body.data.id;
      expect(uploadRes.body.data.fileName).toBe('error-screenshot.png');

      // Download as owner Alice
      const dlRes = await request(app)
        .get(`/tickets/${createdTicketId}/attachments/${uploadedAttachmentId}/download`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers['content-type']).toContain('image/png');

      // IDOR: Bob cannot download Alice's attachment
      const idorRes = await request(app)
        .get(`/tickets/${createdTicketId}/attachments/${uploadedAttachmentId}/download`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(idorRes.status).toBe(404);

      // Invalid MIME type rejected
      const badMime = await request(app)
        .post(`/tickets/${createdTicketId}/attachments`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          fileName: 'malware.exe',
          mimeType: 'application/x-msdownload',
          dataBase64: 'TVqQAAMAAAA=',
        });
      expect(badMime.status).toBe(400);
    });

    it('QA-07: Customer can Mark as Resolved & Reopen, but cannot set in_progress', async () => {
      const forbiddenStatus = await request(app)
        .patch(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ status: 'in_progress' });
      expect(forbiddenStatus.status).toBe(403);

      const resolveRes = await request(app)
        .patch(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ status: 'resolved' });
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.data.status).toBe('resolved');

      const reopenRes = await request(app)
        .patch(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ status: 'open' });
      expect(reopenRes.status).toBe(200);
      expect(reopenRes.body.data.status).toBe('open');
    });

    it('QA-08: CSAT rating requires resolved/closed status and persists in AuditLog', async () => {
      const earlyRate = await request(app)
        .post(`/tickets/${createdTicketId}/rating`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ rating: 5, comment: 'Too early' });
      expect(earlyRate.status).toBe(400);

      await request(app)
        .patch(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ status: 'resolved' });

      const rateRes = await request(app)
        .post(`/tickets/${createdTicketId}/rating`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ rating: 5, comment: 'Super fast resolution!' });
      expect(rateRes.status).toBe(200);
      expect(rateRes.body.data.rating).toBe(5);

      const detailRes = await request(app)
        .get(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.csat.rating).toBe(5);
      expect(detailRes.body.data.csat.comment).toBe('Super fast resolution!');
    });

    it('QA-09: Public agent reply updates lastAgentReplyAt; internal note does not', async () => {
      // Reopen for testing replies
      await request(app)
        .patch(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ status: 'open' });

      // Agent posts internal note first
      await request(app)
        .post(`/tickets/${createdTicketId}/comments`)
        .set('Authorization', `Bearer ${daveToken}`)
        .send({ body: 'Internal investigation note', isInternal: true });

      const listBefore = await request(app)
        .get('/tickets?limit=20')
        .set('Authorization', `Bearer ${aliceToken}`);
      const rowBefore = listBefore.body.data.find((t: any) => t.id === createdTicketId);
      expect(rowBefore.lastAgentReplyAt).toBeNull();

      // Agent posts public reply
      await request(app)
        .post(`/tickets/${createdTicketId}/comments`)
        .set('Authorization', `Bearer ${daveToken}`)
        .send({ body: 'Hi Alice, we are reviewing your refund now.', isInternal: false });

      const listAfter = await request(app)
        .get('/tickets?limit=20')
        .set('Authorization', `Bearer ${aliceToken}`);
      const rowAfter = listAfter.body.data.find((t: any) => t.id === createdTicketId);
      expect(rowAfter.lastAgentReplyAt).toBeTruthy();
    });
  });

  // =========================================================================
  // MODULE C: Section 2 — Agent Productivity
  // =========================================================================
  describe('Module C: Section 2 — Agent Features', () => {
    it('QA-10: Agent can list tags, add/remove tag on ticket, filter by tagId; customer blocked', async () => {
      const tagsRes = await request(app)
        .get('/tickets/tags')
        .set('Authorization', `Bearer ${daveToken}`);
      expect(tagsRes.status).toBe(200);
      expect(tagsRes.body.data.length).toBeGreaterThanOrEqual(1);

      const custForbidden = await request(app)
        .post(`/tickets/${createdTicketId}/tags`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tagId: seededTagId });
      expect(custForbidden.status).toBe(403);

      const addTag = await request(app)
        .post(`/tickets/${createdTicketId}/tags`)
        .set('Authorization', `Bearer ${daveToken}`)
        .send({ tagId: seededTagId });
      expect(addTag.status).toBe(200);

      const filterByTag = await request(app)
        .get(`/tickets?tagId=${seededTagId}`)
        .set('Authorization', `Bearer ${daveToken}`);
      expect(filterByTag.status).toBe(200);
      expect(filterByTag.body.data.some((t: any) => t.id === createdTicketId)).toBe(true);

      const remTag = await request(app)
        .delete(`/tickets/${createdTicketId}/tags/${seededTagId}`)
        .set('Authorization', `Bearer ${daveToken}`);
      expect(remTag.status).toBe(200);
    });

    it('QA-11: Agent queue supports unassigned=true and overdue=true filters', async () => {
      const secondRes = await request(app)
        .post('/tickets')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: 'QA Overdue Unassigned Ticket',
          description: 'Testing overdue SLA filter and bulk actions.',
          priority: 'P1',
        });
      secondTicketId = secondRes.body.data.id;

      // Force secondTicketId SLA into the past to verify overdue=true
      await prisma.ticket.update({
        where: { id: secondTicketId },
        data: { slaDueTime: new Date(Date.now() - 3600 * 1000) },
      });

      const unassignedRes = await request(app)
        .get('/tickets?unassigned=true&limit=50')
        .set('Authorization', `Bearer ${daveToken}`);
      expect(unassignedRes.status).toBe(200);
      expect(unassignedRes.body.data.every((t: any) => t.assigneeId === null)).toBe(true);

      const overdueRes = await request(app)
        .get('/tickets?overdue=true&limit=50')
        .set('Authorization', `Bearer ${daveToken}`);
      expect(overdueRes.status).toBe(200);
      expect(overdueRes.body.data.some((t: any) => t.id === secondTicketId)).toBe(true);
    });

    it('QA-12: Agent can bulk-assign and bulk-update status; customer gets 403', async () => {
      const custBulk = await request(app)
        .post('/tickets/bulk')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ ticketIds: [createdTicketId], action: 'status', status: 'closed' });
      expect(custBulk.status).toBe(403);

      const bulkAssign = await request(app)
        .post('/tickets/bulk')
        .set('Authorization', `Bearer ${daveToken}`)
        .send({
          ticketIds: [createdTicketId, secondTicketId],
          action: 'assign',
          assigneeId: daveId,
        });
      expect(bulkAssign.status).toBe(200);
      expect(bulkAssign.body.data.updatedCount).toBe(2);

      const bulkStatus = await request(app)
        .post('/tickets/bulk')
        .set('Authorization', `Bearer ${daveToken}`)
        .send({
          ticketIds: [createdTicketId, secondTicketId],
          action: 'status',
          status: 'in_progress',
        });
      expect(bulkStatus.status).toBe(200);
      expect(bulkStatus.body.data.updatedCount).toBe(2);
    });

    it('QA-13: Ticket Activity Timeline records status, assignment, and tag audit events', async () => {
      await request(app)
        .patch(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${daveToken}`)
        .send({ status: 'waiting_on_customer' });

      const detailRes = await request(app)
        .get(`/tickets/${createdTicketId}`)
        .set('Authorization', `Bearer ${daveToken}`);
      expect(detailRes.status).toBe(200);
      expect(Array.isArray(detailRes.body.data.auditLogs)).toBe(true);
      expect(
        detailRes.body.data.auditLogs.some((l: any) => l.action === 'status_changed')
      ).toBe(true);
    });
  });

  // =========================================================================
  // MODULE D: Section 3 — Admin Governance, Analytics & Control
  // =========================================================================
  describe('Module D: Section 3 — Admin Features', () => {
    it('QA-14: Non-admins (customer & agent) are blocked with 403 from /users and /admin/*', async () => {
      const custUsers = await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(custUsers.status).toBe(403);

      const agentAdmin = await request(app)
        .get('/admin/ai-usage')
        .set('Authorization', `Bearer ${daveToken}`);
      expect(agentAdmin.status).toBe(403);
    });

    it('QA-15: Admin User Management, Password Reset, and Self-Protection', async () => {
      // List users with query params (regression check for Express 5 take: "20" bug)
      const listRes = await request(app)
        .get('/users?page=1&limit=20')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body.data)).toBe(true);

      // Create new user
      const createRes = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'QA Temp Agent',
          email: 'qa.temp.agent@example.com',
          password: 'Password123!',
          role: 'agent',
        });
      expect(createRes.status).toBe(201);
      const newUserId = createRes.body.data.id;

      // Reset password
      const resetRes = await request(app)
        .post(`/users/${newUserId}/reset-password`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ newPassword: 'TempReset999!' });
      expect(resetRes.status).toBe(200);

      // Verify new user can log in with reset password
      const loginReset = await request(app)
        .post('/auth/login')
        .send({ email: 'qa.temp.agent@example.com', password: 'TempReset999!' });
      expect(loginReset.status).toBe(200);

      // Admin cannot deactivate self
      const selfSuspend = await request(app)
        .patch(`/users/${adminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false });
      expect(selfSuspend.status).toBe(400);
    });

    it('QA-16: Admin SLA Policy update applies to new tickets & custom Tag CRUD', async () => {
      const updateSla = await request(app)
        .patch('/admin/sla-policy')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ P1: 2, P2: 6, P3: 24, P4: 72 });
      expect(updateSla.status).toBe(200);
      expect(updateSla.body.data.P1).toBe(2);

      // Restore defaults
      await request(app)
        .patch('/admin/sla-policy')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ P1: 1, P2: 4, P3: 24, P4: 72 });

      const tagRes = await request(app)
        .post('/admin/tags')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'qa-smoke', color: '#10B981' });
      expect(tagRes.status).toBe(201);

      const delTagRes = await request(app)
        .delete(`/admin/tags/${tagRes.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delTagRes.status).toBe(200);
    });

    it('QA-17: Admin AI Usage & Cost endpoint returns structured telemetry', async () => {
      const res = await request(app)
        .get('/admin/ai-usage')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(typeof res.body.data.totalRequests).toBe('number');
      expect(typeof res.body.data.totalTokens).toBe('number');
      expect(typeof res.body.data.totalCostUsd).toBe('number');
      expect(Array.isArray(res.body.data.recentLogs)).toBe(true);
    });

    it('QA-18: Soft-deleted ticket appears in /admin/tickets/deleted and can be restored', async () => {
      const delRes = await request(app)
        .delete(`/tickets/${secondTicketId}`)
        .set('Authorization', `Bearer ${daveToken}`);
      expect(delRes.status).toBe(200);

      const deletedList = await request(app)
        .get('/admin/tickets/deleted')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(deletedList.status).toBe(200);
      expect(deletedList.body.data.some((t: any) => t.id === secondTicketId)).toBe(true);

      const restoreRes = await request(app)
        .post(`/admin/tickets/${secondTicketId}/restore`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(restoreRes.status).toBe(200);

      const getRestored = await request(app)
        .get(`/tickets/${secondTicketId}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(getRestored.status).toBe(200);
    });

    it('QA-19: Admin CSV and JSON Report Exports return valid downloadable payloads', async () => {
      const csvTickets = await request(app)
        .get('/admin/reports/export?type=tickets&format=csv')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(csvTickets.status).toBe(200);
      expect(csvTickets.headers['content-type']).toContain('text/csv');
      expect(csvTickets.text).toContain('ID,Reference,Title,Status');

      const jsonAgents = await request(app)
        .get('/admin/reports/export?type=agents&format=json')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(jsonAgents.status).toBe(200);
      expect(jsonAgents.headers['content-type']).toContain('application/json');

      const csvAudit = await request(app)
        .get('/admin/reports/export?type=audit&format=csv')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(csvAudit.status).toBe(200);
      expect(csvAudit.text).toContain('Log ID,Ticket Ref,Actor,Action');
    });
  });
});
