import type { FastifyInstance } from 'fastify';
import {
  harnessConfiguration,
  ensureHarnessRun,
  harnessHash,
  withPlatform,
  withTenant,
  type Prisma,
} from '@void-space/db';
import {
  harnessCandidateSchema,
  harnessDatasetCasesSchema,
  providerPolicySchema,
  SYNTHETIC_HARNESS_CASES,
} from '@void-space/types';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requirePlatformConsole } from './routes';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors';
const json = (value: unknown) => value as Prisma.InputJsonValue;
export async function harnessGovernanceRoutes(app: FastifyInstance) {
  const admin = {
    preHandler: async (request: Parameters<typeof requirePlatformConsole>[0]) => {
      await requirePlatformConsole(request, true);
    },
  };
  app.get('/platform/harness', admin, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const { access } = await requirePlatformConsole(request, true);
    const configuration = await harnessConfiguration(access.userId);
    return withPlatform(async (db) => ({
      configuration,
      records: await db.harnessGovernance.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
      feedback: await db.$queryRaw`SELECT * FROM harness_consented_feedback()`,
      metrics: await db.$queryRaw`SELECT harness_metrics() AS metrics`,
    }));
  });
  app.post('/platform/harness/proposals', admin, async (request) => {
    const { access, user } = await requirePlatformConsole(request, true);
    z.object({ authorizeBudget: z.literal(true) })
      .strict()
      .parse(request.body);
    const id = randomUUID();
    await withPlatform((db) =>
      db.harnessGovernance.create({
        data: {
          id,
          kind: 'candidate',
          status: 'queued',
          actorId: access.userId,
          payload: { origin: 'aggregate_metrics_and_synthetic_cases' },
        },
      }),
    );
    await withTenant(user.tenantId, async (db) => {
      await db.learningTask.create({
        data: {
          id,
          tenantId: user.tenantId,
          ownerId: access.userId,
          kind: 'harness_proposal',
          input: { candidateId: id },
        },
      });
      await ensureHarnessRun(db, user.tenantId, access.userId, id, 'bullmq', {
        evaluationBudget: { attempts: 2, tokens: 16000, activeMs: 90000 },
      });
      await db.harnessOutbox.create({
        data: {
          tenantId: user.tenantId,
          ownerId: access.userId,
          runId: id,
          operationKey: `proposal-${id}`,
        },
      });
    });
    await withPlatform((db) =>
      db.platformEvent.create({
        data: { actorId: access.userId, action: 'harness.proposal_authorized', targetId: id },
      }),
    );
    return { id };
  });
  app.post('/platform/harness/providers', admin, async (request) => {
    const { access } = await requirePlatformConsole(request, true),
      policy = providerPolicySchema.parse(request.body);
    for (const url of [policy.textBaseUrl, policy.visionBaseUrl, policy.imageUrl].filter(
      (x): x is string => Boolean(x),
    )) {
      const u = new URL(url);
      if (
        u.username ||
        u.password ||
        u.hash ||
        u.search ||
        !(
          u.protocol === 'https:' ||
          (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))
        )
      )
        throw new ValidationError(
          'Use HTTPS or an explicit loopback development endpoint without credentials.',
        );
    }
    return withPlatform((db) =>
      db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('harness-governance'))`;
        await tx.harnessGovernance.updateMany({
          where: { kind: 'provider', status: 'active' },
          data: { status: 'retired' },
        });
        const record = await tx.harnessGovernance.create({
          data: {
            kind: 'provider',
            status: 'active',
            actorId: access.userId,
            payload: json(policy),
          },
        });
        await tx.platformEvent.create({
          data: {
            actorId: access.userId,
            action: 'harness.provider_activated',
            targetId: record.id,
            details: { version: harnessHash(policy) },
          },
        });
        return { record };
      }),
    );
  });
  app.post('/platform/harness/candidates', admin, async (request) => {
    const { access } = await requirePlatformConsole(request, true),
      candidate = harnessCandidateSchema.parse(request.body);
    return withPlatform(async (db) => {
      const record = await db.harnessGovernance.create({
        data: { kind: 'candidate', actorId: access.userId, payload: json(candidate) },
      });
      await db.platformEvent.create({
        data: { actorId: access.userId, action: 'harness.candidate_created', targetId: record.id },
      });
      return { record };
    });
  });
  app.post('/platform/harness/datasets', admin, async (request) => {
    const { access } = await requirePlatformConsole(request, true),
      input = z
        .object({
          title: z.string().min(3).max(200),
          cases: harnessDatasetCasesSchema.default(SYNTHETIC_HARNESS_CASES),
        })
        .strict()
        .parse(request.body);
    return withPlatform(async (db) => {
      const consented = await db.$queryRaw<
        { id: string; correction: string }[]
      >`SELECT * FROM harness_consented_feedback()`;
      for (const c of input.cases)
        if (
          c.feedbackId &&
          !consented.some((f) => f.id === c.feedbackId && f.correction === c.context)
        )
          throw new ValidationError(
            'Private examples need current explicit consent and a reviewed correction.',
          );
      const record = await db.harnessGovernance.create({
        data: { kind: 'dataset', status: 'reviewed', actorId: access.userId, payload: json(input) },
      });
      await db.platformEvent.create({
        data: { actorId: access.userId, action: 'harness.dataset_reviewed', targetId: record.id },
      });
      return { record };
    });
  });
  app.post('/platform/harness/evaluations', admin, async (request) => {
    const { access, user } = await requirePlatformConsole(request, true),
      input = z
        .object({
          candidateId: z.string().uuid(),
          datasetId: z.string().uuid(),
          authorizeBudget: z.literal(true),
        })
        .strict()
        .parse(request.body);
    const configuration = await harnessConfiguration(access.userId, true);
    const evaluation = await withPlatform(async (db) => {
      const candidate = await db.harnessGovernance.findFirst({
          where: { id: input.candidateId, kind: 'candidate', status: 'draft' },
        }),
        dataset = await db.harnessGovernance.findFirst({
          where: { id: input.datasetId, kind: 'dataset', status: 'reviewed' },
        });
      if (!candidate || !dataset) throw new NotFoundError('Reviewed candidate and dataset');
      harnessCandidateSchema.parse(candidate.payload);
      harnessDatasetCasesSchema.parse((dataset.payload as { cases: unknown }).cases);
      const record = await db.harnessGovernance.create({
        data: {
          kind: 'evaluation',
          status: 'queued',
          actorId: access.userId,
          parentId: candidate.id,
          payload: json({
            ...input,
            providerVersion: configuration.providerVersion,
            budget: { attempts: 16, tokens: 64000, activeMs: 600000 },
            datasetVersion: harnessHash(dataset.payload),
            candidateVersion: harnessHash(candidate.payload),
          }),
        },
      });
      await db.platformEvent.create({
        data: {
          actorId: access.userId,
          action: 'harness.evaluation_authorized',
          targetId: record.id,
        },
      });
      return record;
    });
    await withTenant(user.tenantId, async (db) => {
      await db.learningTask.create({
        data: {
          id: evaluation.id,
          tenantId: user.tenantId,
          ownerId: access.userId,
          kind: 'harness_evaluation',
          input: { evaluationId: evaluation.id },
        },
      });
      await ensureHarnessRun(db, user.tenantId, access.userId, evaluation.id, 'bullmq', {
        evaluationId: evaluation.id,
      });
      await db.harnessOutbox.create({
        data: {
          tenantId: user.tenantId,
          ownerId: access.userId,
          runId: evaluation.id,
          operationKey: `evaluation-${evaluation.id}`,
        },
      });
    });
    return { evaluation };
  });
  app.post('/platform/harness/releases', admin, async (request) => {
    const { access } = await requirePlatformConsole(request, true),
      input = z
        .object({
          evaluationId: z.string().uuid(),
          mode: z.enum(['canary', 'promote', 'rollback']),
          releaseId: z.string().uuid().optional(),
        })
        .strict()
        .parse(request.body);
    const configuration = await harnessConfiguration(access.userId, true);
    return withPlatform((db) =>
      db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('harness-governance'))`;
        if (input.mode === 'rollback') {
          const release = await tx.harnessGovernance.findFirst({
            where: { id: input.releaseId, kind: 'release', status: 'retired' },
          });
          if (!release) throw new NotFoundError('Previous release');
          const evaluated = release.parentId
            ? await tx.harnessGovernance.findFirst({
                where: { id: release.parentId, kind: 'evaluation', status: 'passed' },
              })
            : null;
          const evidence = evaluated?.payload as
            { datasetId?: string; datasetVersion?: string; providerVersion?: string } | undefined;
          const dataset = evidence?.datasetId
            ? await tx.harnessGovernance.findFirst({
                where: { id: evidence.datasetId, kind: 'dataset', status: 'reviewed' },
              })
            : null;
          if (
            !evidence ||
            !dataset ||
            harnessHash(dataset.payload) !== evidence.datasetVersion ||
            evidence.providerVersion !== configuration.providerVersion
          )
            throw new ConflictError(
              'Rollback evidence is stale. Re-evaluate before restoring this release.',
            );
          const examples = (dataset.payload as { cases: { feedbackId?: string }[] }).cases;
          const consented = await tx.$queryRaw<
            { id: string }[]
          >`SELECT * FROM harness_consented_feedback()`;
          if (examples.some((c) => c.feedbackId && !consented.some((f) => f.id === c.feedbackId)))
            throw new ConflictError('Example consent was revoked.');
          await tx.harnessGovernance.updateMany({
            where: { kind: 'release', status: { in: ['active', 'canary'] } },
            data: { status: 'retired' },
          });
          await tx.harnessGovernance.update({
            where: { id: release.id },
            data: { status: 'active' },
          });
          await tx.platformEvent.create({
            data: {
              actorId: access.userId,
              action: 'harness.release_rollback',
              targetId: release.id,
            },
          });
          return { releaseId: release.id };
        }
        const evaluation = await tx.harnessGovernance.findFirst({
          where: { id: input.evaluationId, kind: 'evaluation', status: 'passed' },
        });
        if (!evaluation) throw new ConflictError('A completed, passing evaluation is required.');
        const payload = evaluation.payload as {
          candidateId: string;
          providerVersion: string;
          baselineReleaseId?: string | null;
          datasetId: string;
          candidateVersion: string;
          datasetVersion: string;
        };
        if (payload.baselineReleaseId !== configuration.releaseId)
          throw new ConflictError('The stable baseline changed. Re-evaluate before release.');
        if (payload.providerVersion !== configuration.providerVersion)
          throw new ConflictError(
            'Provider policy changed. Re-evaluate this candidate before release.',
          );
        const candidate = await tx.harnessGovernance.findUniqueOrThrow({
            where: { id: payload.candidateId },
          }),
          dataset = await tx.harnessGovernance.findUniqueOrThrow({
            where: { id: payload.datasetId },
          });
        if (
          harnessHash(candidate.payload) !== payload.candidateVersion ||
          harnessHash(dataset.payload) !== payload.datasetVersion
        )
          throw new ConflictError('Evaluation inputs changed.');
        const cases = (dataset.payload as { cases: { feedbackId?: string }[] }).cases;
        const consented = await tx.$queryRaw<
          { id: string }[]
        >`SELECT * FROM harness_consented_feedback()`;
        if (cases.some((c) => c.feedbackId && !consented.some((f) => f.id === c.feedbackId)))
          throw new ConflictError(
            'Example consent was revoked. Re-evaluate with a current dataset.',
          );
        const canary = await tx.harnessGovernance.findFirst({
          where: { kind: 'release', parentId: evaluation.id, status: 'canary' },
        });
        if (input.mode === 'promote' && !canary)
          throw new ConflictError('Review a ten-percent canary before full promotion.');
        await tx.harnessGovernance.updateMany({
          where: {
            kind: 'release',
            status: input.mode === 'canary' ? 'canary' : { in: ['active', 'canary'] },
          },
          data: { status: 'retired' },
        });
        const release = await tx.harnessGovernance.create({
          data: {
            kind: 'release',
            status: input.mode === 'canary' ? 'canary' : 'active',
            parentId: evaluation.id,
            actorId: access.userId,
            payload: json(candidate.payload),
          },
        });
        await tx.platformEvent.create({
          data: {
            actorId: access.userId,
            action: `harness.release_${input.mode}`,
            targetId: release.id,
          },
        });
        return { release };
      }),
    );
  });
}
