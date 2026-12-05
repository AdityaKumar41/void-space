import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import {
  withTenant,
  demoId,
  ensureHarnessRun,
  prepareHarnessStep,
  recordHarnessDecision,
  claimHarnessStep,
} from '@void-space/db';
import { dispatchHarnessOutbox } from '../src/learning/outbox';
const tenant = demoId('tenant:aurora'),
  runs: string[] = [],
  jobs: string[] = [];
let owner: string;
beforeAll(async () => {
  owner = (
    await withTenant(tenant, (db) =>
      db.user.findFirstOrThrow({ where: { email: 'creator@aurora.dev' } }),
    )
  ).id;
});
afterAll(async () => {
  await withTenant(tenant, async (db) => {
    await db.learningAgentRun.deleteMany({ where: { id: { in: runs } } });
    await db.learningTask.deleteMany({ where: { id: { in: runs } } });
    await db.job.deleteMany({ where: { id: { in: jobs } } });
  });
});
async function fixture() {
  const id = randomUUID();
  runs.push(id);
  await withTenant(tenant, async (db) => {
    await db.learningTask.create({
      data: { id, tenantId: tenant, ownerId: owner, kind: 'agent_turn', input: {} },
    });
    await ensureHarnessRun(db, tenant, owner, id, 'bullmq');
  });
  const step = await prepareHarnessStep(tenant, owner, id, 'answer', 'respond', {
    summary: 'Explain a synthetic cube',
  });
  await recordHarnessDecision(tenant, owner, id, step.id, {
    decision: 'approve',
    revision: step.revision,
    manifestHash: step.manifestHash,
    requestKey: randomUUID(),
  });
  return { id, step };
}
it('retries failed queue delivery with the same operation ID', async () => {
  const { id } = await fixture();
  const outbox = await withTenant(tenant, (db) =>
    db.harnessOutbox.findFirstOrThrow({ where: { runId: id } }),
  );
  jobs.push(outbox.id);
  const enqueue = vi.fn(async () => ({ enqueued: false })),
    producer = { enqueue, close: async () => {} };
  await dispatchHarnessOutbox(producer);
  expect(
    enqueue.mock.calls.some((c) => (c as unknown as [{ id: string }])[0].id === outbox.id),
  ).toBe(true);
  await withTenant(tenant, (db) =>
    db.harnessOutbox.update({ where: { id: outbox.id }, data: { availableAt: new Date(0) } }),
  );
  enqueue.mockResolvedValue({ enqueued: true });
  await dispatchHarnessOutbox(producer);
  expect(
    (
      await withTenant(tenant, (db) =>
        db.harnessOutbox.findUniqueOrThrow({ where: { id: outbox.id } }),
      )
    ).status,
  ).toBe('dispatched');
  expect(await withTenant(tenant, (db) => db.job.count({ where: { id: outbox.id } }))).toBe(1);
});
it('requires a new approval after an abandoned execution lease', async () => {
  const { id, step } = await fixture();
  const claimed = await claimHarnessStep(tenant, owner, step.id);
  await withTenant(tenant, (db) =>
    db.harnessStep.update({ where: { id: step.id }, data: { leaseUntil: new Date(0) } }),
  );
  await dispatchHarnessOutbox({ enqueue: async () => ({ enqueued: true }), close: async () => {} });
  const failed = await withTenant(tenant, (db) =>
    db.harnessStep.findUniqueOrThrow({ where: { id: step.id } }),
  );
  expect(failed.status).toBe('failed');
  expect(failed.leaseToken).toBeNull();
  expect(failed.leaseToken).not.toBe(claimed.step.leaseToken);
  const all = await withTenant(tenant, (db) => db.job.findMany({ where: { entityId: id } }));
  jobs.push(...all.map((j) => j.id));
});
