import { lessonPlanSchema, readLessonLicense } from '@void-space/types';
import type { Prisma } from '../generated/client';
import type { TenantClient } from './tenant';
/** Only a confirmed licence can make a release discoverable. */
export async function syncLessonListing(
  db: TenantClient,
  release: Prisma.LessonPlanReleaseGetPayload<Record<string, never>>,
) {
  const license = readLessonLicense(release.licensing);
  if (release.reviewed && release.visibility === 'public' && license?.status === 'active') {
    const plan = lessonPlanSchema.parse(release.definition);
    const data = {
      tenantId: release.tenantId,
      title: plan.title,
      summary: plan.summary,
      audience: plan.audience,
      durationMinutes: plan.durationMinutes,
      authorLabel: license.authorLabel ?? 'Reviewed by its author',
    };
    await db.publicLessonEntry.upsert({
      where: { id: release.id },
      create: { id: release.id, ...data },
      update: data,
    });
  } else await db.publicLessonEntry.deleteMany({ where: { id: release.id } });
}
