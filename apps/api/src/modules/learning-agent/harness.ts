import type { FastifyInstance } from 'fastify';
import {
  revokeHarnessFeedbackConsent,
  HarnessConflict,
  recordHarnessDecision,
  refreshHarnessStep,
  withTenant,
} from '@void-space/db';
import { approvalDecisionSchema, harnessFeedbackSchema } from '@void-space/types';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../../lib/errors';
import { requirePrivateAuthor } from '../learning-hub/access';
const params = z.object({ id: z.string().uuid(), stepId: z.string().uuid() });
export async function harnessRoutes(app: FastifyInstance) {
  const auth = { preHandler: app.authenticate };
  app.get('/learning/harness/approvals', auth, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    const p = request.principal!;
    return withTenant(p.tenantId, async (db) => ({
      steps: await db.harnessStep.findMany({
        where: {
          ownerId: p.userId,
          status: { in: ['awaiting_approval', 'approved', 'running', 'failed'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    }));
  });
  app.get('/learning/agent/runs/:id', auth, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    const p = request.principal!,
      { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    return withTenant(p.tenantId, async (db) => {
      const run = await db.learningAgentRun.findFirst({ where: { id, ownerId: p.userId } });
      if (!run) throw new NotFoundError('Run');
      const task = await db.learningTask.findFirstOrThrow({ where: { id, ownerId: p.userId } });
      return {
        id,
        status: task.status,
        workflowVersion: run.workflowVersion,
        steps: await db.harnessStep.findMany({
          where: { runId: id, ownerId: p.userId },
          orderBy: { createdAt: 'asc' },
        }),
        artifacts: await db.harnessArtifact.findMany({
          where: { runId: id, ownerId: p.userId },
          orderBy: { createdAt: 'asc' },
        }),
      };
    });
  });
  app.post('/learning/agent/runs/:id/steps/:stepId/approval', auth, async (request) => {
    const p = request.principal!;
    requirePrivateAuthor(p);
    const { id, stepId } = params.parse(request.params);
    const input = approvalDecisionSchema.parse(request.body);
    try {
      return await recordHarnessDecision(p.tenantId, p.userId, id, stepId, input);
    } catch (error) {
      if (error instanceof HarnessConflict) throw new ConflictError(error.message);
      throw error;
    }
  });
  app.post('/learning/agent/runs/:id/steps/:stepId/refresh', auth, async (request) => {
    const p = request.principal!;
    requirePrivateAuthor(p);
    const { id, stepId } = params.parse(request.params);
    try {
      return { step: await refreshHarnessStep(p.tenantId, p.userId, id, stepId) };
    } catch (error) {
      if (error instanceof HarnessConflict) throw new ConflictError(error.message);
      throw error;
    }
  });
  app.get('/learning/harness/artifacts', auth, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    const p = request.principal!;
    return withTenant(p.tenantId, async (db) => ({
      artifacts: await db.harnessArtifact.findMany({
        where: { ownerId: p.userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    }));
  });
  app.get('/learning/harness/feedback', auth, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    const p = request.principal!;
    return withTenant(p.tenantId, async (db) => ({
      feedback: await db.harnessFeedback.findMany({
        where: { ownerId: p.userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    }));
  });
  app.post('/learning/harness/artifacts/:id/feedback', auth, async (request) => {
    const p = request.principal!,
      { id } = z.object({ id: z.string().uuid() }).parse(request.params),
      input = harnessFeedbackSchema.parse(request.body);
    return withTenant(p.tenantId, async (db) => {
      if (!(await db.harnessArtifact.findFirst({ where: { id, ownerId: p.userId } })))
        throw new NotFoundError('Artifact');
      return {
        feedback: await db.harnessFeedback.create({
          data: { tenantId: p.tenantId, ownerId: p.userId, artifactId: id, ...input },
        }),
      };
    });
  });
  app.delete('/learning/harness/feedback/:id/consent', auth, async (request) => {
    const p = request.principal!,
      { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    try {
      await revokeHarnessFeedbackConsent(p.tenantId, p.userId, id);
      return { revoked: true };
    } catch (error) {
      if (error instanceof HarnessConflict) throw new NotFoundError('Feedback');
      throw error;
    }
  });
  app.post('/learning/harness/artifacts/:id/review', auth, async (request) => {
    const p = request.principal!;
    requirePrivateAuthor(p);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    z.object({ confirmed: z.literal(true) })
      .strict()
      .parse(request.body);
    return withTenant(p.tenantId, async (db) => {
      const artifact = await db.harnessArtifact.findFirst({ where: { id, ownerId: p.userId } });
      if (!artifact) throw new NotFoundError('Artifact');
      if (artifact.referenceId && ['generate_image', 'image_generate'].includes(artifact.kind)) {
        const source = await db.learningSource.findFirst({
          where: { id: artifact.referenceId, ownerId: p.userId },
        });
        if (!source) throw new NotFoundError('Image');
        const metadata =
          source.metadata && typeof source.metadata === 'object' && !Array.isArray(source.metadata)
            ? source.metadata
            : {};
        await db.learningSource.update({
          where: { id: source.id },
          data: {
            metadata: {
              ...metadata,
              reviewed: true,
              reviewedBy: p.userId,
              reviewedAt: new Date().toISOString(),
            },
          },
        });
      }
      return {
        artifact: await db.harnessArtifact.update({
          where: { id },
          data: { reviewStatus: 'reviewed' },
        }),
      };
    });
  });
}
