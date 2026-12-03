import { sendAssetContent } from '../content/routes';
import { sendPrivateFile } from '../../lib/private-files';

import { withTenant, prisma, isLearningStoragePath } from '@void-space/db';
import { learnerLessonPlan, lessonPlanSchema } from '@void-space/types';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { ApiEnv } from '../../env';
import { NotFoundError, ForbiddenError } from '../../lib/errors';
import { requirePrivateAuthor } from '../learning-hub/access';
import { changeLessonAudience, dispatchLessonLicense } from './licensing';
import type { JobProducer } from '../../lib/jobs';
import {
  lessonLicenseTypeSchema,
  readLessonLicense,
  LESSON_LICENSE_TERMS,
} from '@void-space/types';
import { accessibleRelease } from './service';
export { syncLessonListing } from '@void-space/db';
export async function publicLessonRoutes(
  app: FastifyInstance,
  { env, producer }: { env: ApiEnv; producer: JobProducer },
) {
  app.get('/learning/public-lessons', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const { q } = z.object({ q: z.string().max(100).optional() }).parse(request.query);
    return {
      lessons: await prisma.publicLessonEntry.findMany({
        where: q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { summary: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {},
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    };
  });
  app.get('/learning/public-lessons/:id', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params),
      entry = await prisma.publicLessonEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundError('Public lesson');
    const release = await withTenant(entry.tenantId, (db) =>
      db.lessonPlanRelease.findFirst({ where: { id, visibility: 'public', reviewed: true } }),
    );
    if (!release) throw new NotFoundError('Public lesson');
    return {
      lesson: entry,
      licensing: readLessonLicense(release.licensing),
      definition: learnerLessonPlan(lessonPlanSchema.parse(release.definition)),
      sourceExcerpts: release.sourceExcerpts,
    };
  });
  app.post(
    '/learning/public-lessons/:id/open',
    { preHandler: app.authenticate },
    async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params),
        entry = await prisma.publicLessonEntry.findUnique({ where: { id } }),
        p = request.principal!;
      if (!entry) throw new NotFoundError('Public lesson');
      await withTenant(p.tenantId, (db) =>
        db.lessonGrant.upsert({
          where: { ownerId_shareId: { ownerId: p.userId, shareId: id } },
          create: {
            tenantId: p.tenantId,
            ownerId: p.userId,
            releaseId: id,
            releaseTenantId: entry.tenantId,
            shareId: id,
          },
          update: {},
        }),
      );
      return { releaseId: id, tenantId: entry.tenantId };
    },
  );
  app.patch(
    '/learning/lesson-plans/releases/:id/visibility',
    { preHandler: app.authenticate },
    async (request) => {
      requirePrivateAuthor(request.principal!);
      const p = request.principal!,
        { id } = z.object({ id: z.string().uuid() }).parse(request.params),
        { visibility, licenseType } = z
          .object({
            visibility: z.enum(['private', 'institution', 'public']),
            licenseType: lessonLicenseTypeSchema.default('All-Rights-Reserved'),
          })
          .strict()
          .parse(request.body);
      if (visibility === 'institution' && !p.permissions.includes('learning:manage'))
        throw new ForbiddenError('Institution sharing requires an authorized educator.');
      const existing = await accessibleRelease(p, p.tenantId, id);
      if (existing.ownerId !== p.userId || !existing.reviewed)
        throw new ForbiddenError('Review and publish your lesson before changing its audience.');
      const release = await withTenant(p.tenantId, async (db) => {
        await db.$queryRaw`SELECT id FROM lesson_plan_releases WHERE id=${id}::uuid FOR UPDATE`;
        const row = await db.lessonPlanRelease.findUniqueOrThrow({ where: { id } });
        return changeLessonAudience(db, row, visibility, licenseType, env);
      });
      await dispatchLessonLicense(producer, p.tenantId, id, release.licensing);
      return {
        release: { id: release.id, visibility: release.visibility, licensing: release.licensing },
      };
    },
  );
  app.get('/learning/lesson-licenses/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const entry = await prisma.publicLessonEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundError('Public lesson licence');
    const release = await withTenant(entry.tenantId, (db) =>
      db.lessonPlanRelease.findFirst({ where: { id, visibility: 'public', reviewed: true } }),
    );
    const license = readLessonLicense(release?.licensing);
    const { identity } = z
      .object({ identity: z.string().max(150).optional() })
      .parse(request.query);
    if (!release || license?.status !== 'active' || (identity && identity !== license.identity))
      throw new NotFoundError('Public lesson licence');
    reply.header('Cache-Control', 'no-store');
    return {
      name: 'Void Space lesson release licence',
      subject: 'lesson-release',
      author: license.authorLabel,
      releaseId: id,
      revision: release.revision,
      contentHash: license.contentHash,
      fingerprint:
        'SHA-256 of canonical sorted-key JSON: {schema: void.lesson-release.v1, releaseId, revision, definition: learner-facing lesson}',
      licenseType: license.licenseType,
      terms: LESSON_LICENSE_TERMS[license.licenseType],
      tokenId: license.tokenId,
      chainId: license.chainId,
      contractAddress: license.contractAddress,
      txHash: license.txHash,
      mintedAt: license.mintedAt,
    };
  });
  app.get('/learning/public-lessons/:id/visual', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params),
      { section } = z.object({ section: z.string() }).parse(request.query),
      entry = await prisma.publicLessonEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundError('Public lesson');
    let assetAddress: string | undefined;
    const source = await withTenant(entry.tenantId, async (db) => {
      const r = await db.lessonPlanRelease.findFirst({
        where: { id, reviewed: true, visibility: 'public' },
      });
      if (!r) throw new NotFoundError('Public lesson');
      const a = lessonPlanSchema
        .parse(r.definition)
        .sections.find((s) => s.id === section)?.activity;
      const sourceId =
        a?.scene.kind === 'diagram'
          ? a.scene.imageSourceId
          : a?.scene.kind === 'model'
            ? a.scene.privateModelId
            : undefined;
      if (
        a?.scene.kind === 'model' &&
        !a.scene.privateModelId &&
        !a.scene.builtin &&
        a.scene.assetId &&
        a.scene.media?.cid
      ) {
        assetAddress = a.scene.media.cid;
        return null;
      }
      if (!sourceId) throw new NotFoundError('Lesson visual');
      return db.learningSource.findFirst({
        where: { id: sourceId, ownerId: r.ownerId, status: 'ready' },
      });
    });
    if (assetAddress) return sendAssetContent(request, reply, assetAddress);
    if (
      !source?.storagePath ||
      !isLearningStoragePath(source.storagePath, env.STAGING_DIR) ||
      !['image/png', 'image/jpeg', 'image/webp', 'model/gltf-binary'].includes(source.mime)
    )
      throw new NotFoundError('Public lesson visual');
    return sendPrivateFile(request, reply, source.storagePath, source.mime, env.STAGING_DIR);
  });
}
