import { type Prisma, withPlatform, withTenant } from '@void-space/db';
import type { WorkerProducer } from '../lib/producer';
import type { Logger } from 'pino';
/** The DB commit is authoritative. Queue delivery is retried with a stable operation ID. */
export async function dispatchHarnessOutbox(producer: WorkerProducer) {
  const abandoned = await withPlatform(
    (db) =>
      db.$queryRaw<
        { id: string; tenant_id: string; owner_id: string; run_id: string }[]
      >`SELECT * FROM harness_recoverable_steps()`,
  );
  for (const item of abandoned)
    await withTenant(item.tenant_id, async (db) => {
      await db.$queryRaw`SELECT id FROM harness_steps WHERE id=${item.id}::uuid FOR UPDATE`;
      const step = await db.harnessStep.findFirst({
        where: { id: item.id, ownerId: item.owner_id },
      });
      if (!step) return;
      if (step.status === 'awaiting_approval' && step.expiresAt < new Date()) {
        await db.harnessStep.update({ where: { id: step.id }, data: { status: 'expired' } });
        await db.learningTask.updateMany({
          where: { id: step.runId, status: 'awaiting_approval' },
          data: { status: 'expired' },
        });
      } else if (step.status === 'running' && step.leaseUntil && step.leaseUntil < new Date()) {
        // A vanished worker can leave an unknown remote outcome. Require a fresh approval.
        await db.harnessStep.update({
          where: { id: step.id },
          data: {
            status: 'failed',
            error:
              'The execution lease expired. The provider may have completed remotely. Review before approving a retry.',
            leaseToken: null,
            leaseUntil: null,
          },
        });
        await db.learningTask.updateMany({
          where: { id: step.runId, status: { notIn: ['cancelled', 'completed'] } },
          data: {
            status: 'failed',
            error: 'Execution was interrupted. Prepare a new approval to retry.',
          },
        });
      }
    });
  const rows = await withPlatform(
    (db) => db.$queryRaw<
      { id: string; tenant_id: string; owner_id: string; run_id: string; queue: string }[]
    >`
 UPDATE harness_outbox SET status='dispatching',lease_until=now()+interval '30 seconds',attempts=attempts+1
 WHERE id IN (SELECT id FROM harness_outbox WHERE (status='pending' OR (status='dispatching' AND lease_until<now())) AND available_at<=now() ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED)
 RETURNING id,tenant_id,owner_id,run_id,queue`,
  );
  for (const row of rows) {
    const task = await withTenant(row.tenant_id, (db) =>
      db.learningTask.findFirst({ where: { id: row.run_id, ownerId: row.owner_id } }),
    );
    if (!task || ['cancelled', 'completed', 'expired'].includes(task.status)) {
      await withPlatform((db) =>
        db.harnessOutbox.update({
          where: { id: row.id },
          data: { status: 'cancelled', leaseUntil: null },
        }),
      );
      continue;
    }
    const queue = row.queue === 'ai-enrichment' ? 'ai-enrichment' : 'learning';
    const payload: Record<string, unknown> =
      queue === 'ai-enrichment'
        ? {
            tenantId: row.tenant_id,
            versionId: (task.input as { versionId: string }).versionId,
            harnessRunId: row.run_id,
          }
        : { tenantId: row.tenant_id, taskId: row.run_id };
    await withTenant(row.tenant_id, (db) =>
      db.job.upsert({
        where: { id: row.id },
        create: {
          id: row.id,
          tenantId: row.tenant_id,
          queue: queue === 'ai-enrichment' ? 'ai_enrichment' : 'learning',
          entityType: 'learning_task',
          entityId: row.run_id,
          payload: payload as Prisma.InputJsonValue,
          maxAttempts: 2,
        },
        update: {},
      }),
    );
    const sent = await producer.enqueue({ id: row.id, queue, payload, maxAttempts: 2 });
    await withPlatform((db) =>
      db.harnessOutbox.update({
        where: { id: row.id },
        data: sent.enqueued
          ? { status: 'dispatched', dispatchedAt: new Date(), leaseUntil: null }
          : { status: 'pending', availableAt: new Date(Date.now() + 5000), leaseUntil: null },
      }),
    );
  }
  return rows.length;
}
export function startHarnessOutbox(producer: WorkerProducer, logger: Logger) {
  if (process.env.LEARNING_HARNESS_VERSION !== '2') return async () => {};
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await dispatchHarnessOutbox(producer);
    } catch (error) {
      logger.error({ err: error }, 'Harness outbox delivery failed');
    } finally {
      busy = false;
    }
  };
  let inFlight: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (!busy) inFlight = tick();
  }, 2000);
  timer.unref();
  inFlight = tick();
  return async () => {
    clearInterval(timer);
    await inFlight;
  };
}
