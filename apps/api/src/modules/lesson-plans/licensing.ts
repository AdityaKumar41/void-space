import { createHash, randomUUID } from 'node:crypto';
import {
  withTenant,
  syncLessonListing,
  recordAudit,
  type TenantClient,
  type Prisma,
} from '@void-space/db';
import {
  canonicalLessonLicenseJson,
  learnerLessonPlan,
  lessonPlanSchema,
  readLessonLicense,
  LESSON_LICENSE_TERMS,
  type LessonLicense,
  type LessonLicenseType,
} from '@void-space/types';
import type { ApiEnv } from '../../env';
import type { JobProducer } from '../../lib/jobs';
import { ConflictError, ServiceUnavailableError } from '../../lib/errors';
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const hash = (value: string) => `0x${createHash('sha256').update(value).digest('hex')}`;

/** Called with the release locked, in the same transaction as its visibility change. */
export async function changeLessonAudience(
  db: TenantClient,
  release: Prisma.LessonPlanReleaseGetPayload<Record<string, never>>,
  visibility: string,
  licenseType: LessonLicenseType,
  env: ApiEnv,
) {
  const current = readLessonLicense(release.licensing);
  if (visibility === 'public' && (!env.CONTRACT_ADDRESS || env.CHAIN_ID !== 43113))
    throw new ServiceUnavailableError(
      'Digital lesson licensing is not configured. Your lesson stays private.',
      'LICENSING_UNAVAILABLE',
    );
  if (visibility === 'public' && current?.status === 'revoking')
    throw new ConflictError(
      'The previous licence is being revoked. Wait for confirmation before publishing again.',
    );
  if (visibility === 'public' && current?.status === 'active') {
    if (current.licenseType !== licenseType)
      throw new ConflictError('Withdraw this release before choosing new licence terms.');
    const updated = await db.lessonPlanRelease.update({
      where: { id: release.id },
      data: { visibility: 'public' },
    });
    await syncLessonListing(db, updated);
    return updated;
  }
  if (visibility === 'public' && current?.status === 'pending') {
    if (current.licenseType !== licenseType)
      throw new ConflictError(
        'Wait for this licence request to finish, or withdraw it before changing terms.',
      );
    return release;
  }
  let license: LessonLicense | null = current;
  let queue = false;
  if (visibility === 'public') {
    const retry = current?.status === 'failed' && current.intent === 'public';
    if (retry && current.licenseType !== licenseType)
      throw new ConflictError(
        'Retry this licence with its original terms, or withdraw it before changing terms.',
      );
    const contentHash = hash(
      canonicalLessonLicenseJson({
        schema: 'void.lesson-release.v1',
        releaseId: release.id,
        revision: release.revision,
        definition: learnerLessonPlan(lessonPlanSchema.parse(release.definition)),
      }),
    );
    const author = await db.user.findUniqueOrThrow({
      where: { id: release.ownerId },
      select: { fullName: true },
    });
    license = {
      ...(retry ? current : {}),
      authorLabel: retry ? current.authorLabel : author.fullName,
      status: 'pending',
      intent: 'public',
      licenseType,
      identity: retry ? current.identity : `lesson-release:${release.id}:${randomUUID()}`,
      jobId: randomUUID(),
      contentHash,
      termsHash: hash(LESSON_LICENSE_TERMS[licenseType]),
      chainId: env.CHAIN_ID,
      contractAddress: env.CONTRACT_ADDRESS!,
      error: undefined,
    };
    queue = true;
  } else if (current && !['revoked'].includes(current.status)) {
    // A previous mint may have reached the chain even if its database transaction failed.
    // Always reconcile/revoke, including an interrupted pending request.
    license = {
      ...current,
      status: 'revoking',
      intent: visibility as LessonLicense['intent'],
      jobId: randomUUID(),
      error: undefined,
    };
    queue = true;
  }
  const updated = await db.lessonPlanRelease.update({
    where: { id: release.id },
    data: {
      visibility: visibility === 'public' ? 'private' : visibility,
      ...(license ? { licensing: json(license) } : {}),
    },
  });
  await syncLessonListing(db, updated);
  if (queue && license) {
    await db.job.create({
      data: {
        id: license.jobId,
        tenantId: release.tenantId,
        queue: 'chain_license',
        status: 'queued',
        entityType: 'lesson-release',
        entityId: release.id,
        payload: {
          tenantId: release.tenantId,
          lessonReleaseId: release.id,
          licenseJobId: license.jobId,
        },
        maxAttempts: 5,
      },
    });
    await recordAudit(
      {
        action: visibility === 'public' ? 'lesson.license_requested' : 'lesson.license_withdrawn',
        entityType: 'lesson-release',
        entityId: release.id,
        actorId: release.ownerId,
        actorLabel: 'lesson author',
        afterState: {
          visibility: updated.visibility,
          licenseType: license.licenseType,
          status: license.status,
        },
      },
      db,
    );
  }
  return updated;
}

/** Dispatch after commit so a fast worker can always see its durable intent. */
export async function dispatchLessonLicense(
  producer: JobProducer,
  tenantId: string,
  releaseId: string,
  value: unknown,
) {
  const license = readLessonLicense(value);
  if (!license || !['pending', 'revoking'].includes(license.status)) return;
  const result = await producer.enqueue({
    id: license.jobId,
    queue: 'chain-license',
    tenantId,
    entityType: 'lesson-release',
    entityId: releaseId,
    payload: { tenantId, lessonReleaseId: releaseId, licenseJobId: license.jobId },
    maxAttempts: 5,
  });
  if (!result.enqueued)
    await withTenant(tenantId, async (db) => {
      await db.$queryRaw`SELECT id FROM lesson_plan_releases WHERE id=${releaseId}::uuid FOR UPDATE`;
      const row = await db.lessonPlanRelease.findUniqueOrThrow({ where: { id: releaseId } });
      const state = readLessonLicense(row.licensing);
      if (state?.jobId !== license.jobId || state.status === 'active' || state.status === 'revoked')
        return;
      await db.lessonPlanRelease.update({
        where: { id: releaseId },
        data: {
          licensing: json({
            ...state,
            status: state.intent === 'public' ? 'failed' : 'revoking',
            error: 'The licensing queue is unavailable. Retry when the worker is running.',
          }),
        },
      });
      await db.job.update({
        where: { id: license.jobId },
        data: {
          status: 'failed',
          error: result.error ?? 'queue unavailable',
          finishedAt: new Date(),
        },
      });
    });
}
