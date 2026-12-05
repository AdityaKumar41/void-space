import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { prisma, platformPrisma } from '../src/client';
import { withPlatform, withTenant } from '../src/tenant';
import {
  claimHarnessStep,
  completeHarnessStep,
  ensureHarnessRun,
  failHarnessStep,
  prepareHarnessStep,
  recordHarnessDecision,
  refreshHarnessStep,
  reserveHarnessAttempt,
  finishHarnessAttempt,
} from '../src/harness';
let tenantId: string, ownerId: string, otherOwner: string, foreignTenant: string;
const runs: string[] = [],
  sources: string[] = [];
beforeAll(async () => {
  const tenants = await withPlatform((db) =>
    db.tenant.findMany({ where: { slug: { in: ['aurora-industrial', 'northwind-safety'] } } }),
  );
  tenantId = tenants[0]!.id;
  foreignTenant = tenants[1]!.id;
  const users = await withTenant(tenantId, (db) => db.user.findMany({ take: 2 }));
  ownerId = users[0]!.id;
  otherOwner = users[1]!.id;
});
afterAll(async () => {
  await withTenant(tenantId, async (db) => {
    await db.learningAgentRun.deleteMany({ where: { id: { in: runs } } });
    await db.learningTask.deleteMany({ where: { id: { in: runs } } });
    await db.learningSource.deleteMany({ where: { id: { in: sources } } });
  });
  await prisma.$disconnect();
  await platformPrisma.$disconnect();
});
async function fixture(withSource = false) {
  const runId = randomUUID();
  runs.push(runId);
  let sourceId: string | undefined;
  await withTenant(tenantId, async (db) => {
    if (withSource) {
      sourceId = randomUUID();
      sources.push(sourceId);
      await db.learningSource.create({
        data: {
          id: sourceId,
          tenantId,
          ownerId,
          title: 'Harness source',
          mime: 'text/plain',
          status: 'ready',
          passages: [{ id: 'p1', page: 1, text: 'A cube has six faces.' }],
        },
      });
    }
    await db.learningTask.create({
      data: { id: runId, tenantId, ownerId, kind: 'agent_turn', input: {} },
    });
    await ensureHarnessRun(db, tenantId, ownerId, runId, 'bullmq');
  });
  const intent = { summary: 'Explain the cube', sourceIds: sourceId ? [sourceId] : [] };
  const step = await prepareHarnessStep(tenantId, ownerId, runId, 'answer', 'respond', intent);
  return { runId, sourceId, step };
}
const approval = (step: { revision: number; manifestHash: string }) => ({
  decision: 'approve' as const,
  revision: step.revision,
  manifestHash: step.manifestHash,
  requestKey: randomUUID(),
});
it('isolates owner and tenant approval access', async () => {
  const { runId, step } = await fixture();
  await expect(
    recordHarnessDecision(tenantId, otherOwner, runId, step.id, approval(step)),
  ).rejects.toThrow('not found');
  await expect(
    recordHarnessDecision(foreignTenant, ownerId, runId, step.id, approval(step)),
  ).rejects.toThrow('not found');
  expect(
    await withTenant(foreignTenant, (db) => db.harnessStep.findMany({ where: { id: step.id } })),
  ).toEqual([]);
});
it('binds approval to the exact manifest and persists an idempotent outbox event', async () => {
  const { runId, step } = await fixture(),
    input = approval(step);
  await expect(
    recordHarnessDecision(tenantId, ownerId, runId, step.id, {
      ...input,
      manifestHash: 'a'.repeat(64),
    }),
  ).rejects.toThrow('changed');
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, input);
  expect((await recordHarnessDecision(tenantId, ownerId, runId, step.id, input)).duplicate).toBe(
    true,
  );
  expect(await withTenant(tenantId, (db) => db.harnessOutbox.count({ where: { runId } }))).toBe(1);
  await expect(
    recordHarnessDecision(tenantId, ownerId, runId, step.id, { ...input, decision: 'reject' }),
  ).rejects.toThrow('reused');
});
it('rejects a stale source, then refreshes the preview and approval revision', async () => {
  const { runId, sourceId, step } = await fixture(true);
  await withTenant(tenantId, (db) =>
    db.learningSource.update({
      where: { id: sourceId! },
      data: { passages: [{ id: 'p1', page: 1, text: 'Revised evidence.' }] },
    }),
  );
  await expect(
    recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step)),
  ).rejects.toThrow('changed');
  const refreshed = await refreshHarnessStep(tenantId, ownerId, runId, step.id);
  expect(refreshed.revision).toBe(step.revision + 1);
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(refreshed));
});
it('requires approval, admits a single lease and reuses a committed artifact', async () => {
  const { runId, step } = await fixture();
  await expect(claimHarnessStep(tenantId, ownerId, step.id)).rejects.toThrow('approval');
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  const claim = await claimHarnessStep(tenantId, ownerId, step.id);
  await expect(claimHarnessStep(tenantId, ownerId, step.id)).rejects.toThrow();
  await completeHarnessStep(
    tenantId,
    ownerId,
    step.id,
    claim.step.leaseToken!,
    { answer: 'Six' },
    'respond',
  );
  expect((await claimHarnessStep(tenantId, ownerId, step.id)).cached).toBe(true);
  expect(
    await withTenant(tenantId, (db) => db.harnessArtifact.count({ where: { stepId: step.id } })),
  ).toBe(1);
});
it('never reuses consumed approval for a failed generation retry', async () => {
  const { runId, step } = await fixture();
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  const claim = await claimHarnessStep(tenantId, ownerId, step.id);
  await failHarnessStep(tenantId, ownerId, step.id, claim.step.leaseToken!, 'Request failed');
  await expect(
    recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step)),
  ).rejects.toThrow('changed');
  const refreshed = await refreshHarnessStep(tenantId, ownerId, runId, step.id);
  expect(refreshed.revision).toBe(1);
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(refreshed));
});
it('persists approval expiry rather than rolling it back on suspension', async () => {
  const { runId, step } = await fixture();
  await withTenant(tenantId, (db) =>
    db.harnessStep.update({ where: { id: step.id }, data: { expiresAt: new Date(0) } }),
  );
  await prepareHarnessStep(tenantId, ownerId, runId, 'answer', 'respond', step.intent);
  expect(
    (
      await withTenant(tenantId, (db) =>
        db.learningTask.findUniqueOrThrow({ where: { id: runId } }),
      )
    ).status,
  ).toBe('expired');
});
it('enforces one active call per owner and charges failed calls against the attempt budget', async () => {
  const { runId, step } = await fixture();
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  await claimHarnessStep(tenantId, ownerId, step.id);
  const first = await reserveHarnessAttempt(
    tenantId,
    ownerId,
    runId,
    step.id,
    'compatible',
    'local',
    100,
    1000,
  );
  await expect(
    reserveHarnessAttempt(tenantId, ownerId, runId, step.id, 'compatible', 'local', 100, 1000),
  ).rejects.toThrow('approval');
  await finishHarnessAttempt(tenantId, ownerId, first.id, {
    status: 'failed',
    inputTokens: 0,
    outputTokens: 0,
    elapsedMs: 20,
  });
  for (let i = 0; i < 3; i++) {
    const usage = await reserveHarnessAttempt(
      tenantId,
      ownerId,
      runId,
      step.id,
      'compatible',
      'local',
      100,
      1000,
    );
    await finishHarnessAttempt(tenantId, ownerId, usage.id, {
      status: 'failed',
      inputTokens: 0,
      outputTokens: 0,
      elapsedMs: 20,
    });
  }
  await expect(
    reserveHarnessAttempt(tenantId, ownerId, runId, step.id, 'compatible', 'local', 100, 1000),
  ).rejects.toThrow('budget');
});
it('denies global governance access to the application role and private steps to platform', async () => {
  await expect(prisma.harnessGovernance.findMany()).rejects.toThrow();
  await expect(platformPrisma.harnessStep.findMany()).rejects.toThrow();
  const [role] = await prisma.$queryRaw<
    { rolcanlogin: boolean; rolbypassrls: boolean; member: boolean }[]
  >`SELECT rolcanlogin,rolbypassrls,pg_has_role(current_user,oid,'MEMBER') AS member FROM pg_roles WHERE rolname='void_harness_reader'`;
  expect(role).toMatchObject({ rolcanlogin: false, rolbypassrls: true, member: false });
});
it('grants only the time left for a repair and still rejects an exhausted step', async () => {
  const { runId, step } = await fixture();
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  await claimHarnessStep(tenantId, ownerId, step.id);
  const first = await reserveHarnessAttempt(
    tenantId,
    ownerId,
    runId,
    step.id,
    'compatible',
    'local',
    100,
    60000,
  );
  await finishHarnessAttempt(tenantId, ownerId, first.id, {
    status: 'failed',
    inputTokens: 0,
    outputTokens: 0,
    elapsedMs: 30000,
  });
  const repair = await reserveHarnessAttempt(
    tenantId,
    ownerId,
    runId,
    step.id,
    'compatible',
    'local',
    100,
    90000,
  );
  expect(repair.timeoutMs).toBe(60000);
  await finishHarnessAttempt(tenantId, ownerId, repair.id, {
    status: 'failed',
    inputTokens: 0,
    outputTokens: 0,
    elapsedMs: 60000,
  });
  await expect(
    reserveHarnessAttempt(tenantId, ownerId, runId, step.id, 'compatible', 'local', 100, 1000),
  ).rejects.toThrow('budget');
});
it('purges reviewed private examples and retires affected releases after consent revocation', async () => {
  const { revokeHarnessFeedbackConsent } = await import('../src/harness');
  const { runId, step } = await fixture();
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  const claim = await claimHarnessStep(tenantId, ownerId, step.id);
  await completeHarnessStep(
    tenantId,
    ownerId,
    step.id,
    claim.step.leaseToken!,
    { answer: 'Six' },
    'respond',
  );
  const artifact = await withTenant(tenantId, (db) =>
    db.harnessArtifact.findUniqueOrThrow({ where: { stepId: step.id } }),
  );
  const feedback = await withTenant(tenantId, (db) =>
    db.harnessFeedback.create({
      data: {
        tenantId,
        ownerId,
        artifactId: artifact.id,
        rating: -1,
        consent: true,
        correction: 'Private reviewed correction',
      },
    }),
  );
  const ids: string[] = [];
  try {
    const dataset = await withPlatform((db) =>
      db.harnessGovernance.create({
        data: {
          kind: 'dataset',
          status: 'reviewed',
          actorId: ownerId,
          payload: {
            title: 'Reviewed private case',
            cases: [{ feedbackId: feedback.id, context: feedback.correction }],
          },
        },
      }),
    );
    ids.push(dataset.id);
    const evaluation = await withPlatform((db) =>
      db.harnessGovernance.create({
        data: {
          kind: 'evaluation',
          status: 'passed',
          actorId: ownerId,
          payload: { datasetId: dataset.id },
        },
      }),
    );
    ids.push(evaluation.id);
    const release = await withPlatform((db) =>
      db.harnessGovernance.create({
        data: {
          kind: 'release',
          status: 'canary',
          actorId: ownerId,
          parentId: evaluation.id,
          payload: { guidance: 'Reviewed draft guidance' },
        },
      }),
    );
    ids.push(release.id);
    await revokeHarnessFeedbackConsent(tenantId, ownerId, feedback.id);
    const records = await withPlatform((db) =>
      db.harnessGovernance.findMany({ where: { id: { in: ids } } }),
    );
    expect(records.every((r) => r.status === 'revoked')).toBe(true);
    expect(JSON.stringify(records)).not.toContain(feedback.correction);
    const consented = await withPlatform(
      (db) => db.$queryRaw<{ id: string }[]>`SELECT * FROM harness_consented_feedback()`,
    );
    expect(consented.some((f) => f.id === feedback.id)).toBe(false);
  } finally {
    await withPlatform((db) => db.harnessGovernance.deleteMany({ where: { id: { in: ids } } }));
  }
});
it('pins the prompt release for an accepted run while new runs receive the new release', async () => {
  const { harnessRunConfiguration } = await import('../src/harness');
  const ids: string[] = [];
  try {
    const first = await withPlatform((db) =>
      db.harnessGovernance.create({
        data: {
          kind: 'release',
          status: 'active',
          actorId: ownerId,
          payload: { guidance: 'First reviewed guidance' },
        },
      }),
    );
    ids.push(first.id);
    const { runId, step } = await fixture();
    await withPlatform((db) =>
      db.harnessGovernance.update({ where: { id: first.id }, data: { status: 'retired' } }),
    );
    const second = await withPlatform((db) =>
      db.harnessGovernance.create({
        data: {
          kind: 'release',
          status: 'active',
          actorId: ownerId,
          payload: { guidance: 'Second reviewed guidance' },
        },
      }),
    );
    ids.push(second.id);
    const configuration = await harnessRunConfiguration(tenantId, ownerId, runId);
    expect(configuration.releaseId).toBe(first.id);
    expect(configuration.guidance).toBe('First reviewed guidance');
    await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
    const next = await fixture();
    expect((await harnessRunConfiguration(tenantId, ownerId, next.runId)).releaseId).toBe(
      second.id,
    );
  } finally {
    await withPlatform((db) => db.harnessGovernance.deleteMany({ where: { id: { in: ids } } }));
  }
});
it('rechecks current generation permissions after approval', async () => {
  const actor = randomUUID(),
    runId = randomUUID();
  runs.push(runId);
  try {
    await withTenant(tenantId, async (db) => {
      const role = await db.role.findUniqueOrThrow({ where: { name: 'Learner' } });
      await db.user.create({
        data: {
          id: actor,
          tenantId,
          email: `harness-role-${actor}@example.invalid`,
          fullName: 'Synthetic role check',
        },
      });
      await db.userRole.create({ data: { tenantId, userId: actor, roleId: role.id } });
      await db.learningTask.create({
        data: { id: runId, tenantId, ownerId: actor, kind: 'agent_turn', input: {} },
      });
      await ensureHarnessRun(db, tenantId, actor, runId, 'bullmq');
    });
    const step = await prepareHarnessStep(tenantId, actor, runId, 'answer', 'respond', {
      summary: 'Synthetic role check',
    });
    await recordHarnessDecision(tenantId, actor, runId, step.id, approval(step));
    await withTenant(tenantId, async (db) => {
      const role = await db.role.findUniqueOrThrow({ where: { name: 'Viewer' } });
      await db.userRole.updateMany({ where: { userId: actor }, data: { roleId: role.id } });
    });
    await expect(claimHarnessStep(tenantId, actor, step.id)).rejects.toThrow('current role');
  } finally {
    await withTenant(tenantId, async (db) => {
      await db.learningAgentRun.deleteMany({ where: { id: runId } });
      await db.user.deleteMany({ where: { id: actor } });
    });
  }
});
it('keeps approval decisions immutable and prevents temporary-table configuration shadowing', async () => {
  const { runId, step } = await fixture();
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  await expect(
    withTenant(tenantId, (db) =>
      db.harnessApproval.updateMany({ where: { stepId: step.id }, data: { decision: 'reject' } }),
    ),
  ).rejects.toThrow();
  const impostor = randomUUID();
  await prisma.$transaction(async (db) => {
    await db.$executeRaw`CREATE TEMP TABLE harness_governance (id uuid,kind varchar,status varchar,payload jsonb)`;
    try {
      await db.$executeRaw`INSERT INTO pg_temp.harness_governance VALUES (${impostor}::uuid,'provider','active','{}'::jsonb)`;
      await db.$executeRaw`GRANT SELECT ON pg_temp.harness_governance TO void_harness_reader`;
      const rows = await db.$queryRaw<{ id: string }[]>`SELECT * FROM harness_configuration()`;
      expect(rows.some((row) => row.id === impostor)).toBe(false);
    } finally {
      await db.$executeRaw`DROP TABLE pg_temp.harness_governance`;
    }
  });
});
it('gives a fresh approval its own attempt allowance while retaining the run ledger', async () => {
  const { runId, step } = await fixture();
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(step));
  let claim = await claimHarnessStep(tenantId, ownerId, step.id);
  for (let i = 0; i < 4; i++) {
    const attempt = await reserveHarnessAttempt(
      tenantId,
      ownerId,
      runId,
      step.id,
      'compatible',
      'local',
      100,
      1000,
    );
    await finishHarnessAttempt(tenantId, ownerId, attempt.id, {
      status: 'failed',
      inputTokens: 0,
      outputTokens: 0,
      elapsedMs: 10,
    });
  }
  await failHarnessStep(tenantId, ownerId, step.id, claim.step.leaseToken!, 'Synthetic failure');
  const fresh = await refreshHarnessStep(tenantId, ownerId, runId, step.id);
  await recordHarnessDecision(tenantId, ownerId, runId, step.id, approval(fresh));
  claim = await claimHarnessStep(tenantId, ownerId, step.id);
  const retry = await reserveHarnessAttempt(
    tenantId,
    ownerId,
    runId,
    step.id,
    'compatible',
    'local',
    100,
    1000,
  );
  await finishHarnessAttempt(tenantId, ownerId, retry.id, {
    status: 'succeeded',
    inputTokens: 1,
    outputTokens: 1,
    elapsedMs: 10,
  });
  expect(await withTenant(tenantId, (db) => db.harnessUsage.count({ where: { runId } }))).toBe(5);
});
