import { withTenant, recordAudit, syncLessonListing, type Prisma } from '@void-space/db';
import { readLessonLicense, type LessonLicense } from '@void-space/types';
import type { ChainClient } from './chain';
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

/** A release lock serializes publication, withdrawal and duplicate deliveries.
 * No lesson content, source text, answer keys or title is uploaded to permanent storage.
 * The registry's content-identifier slot holds an explicitly prefixed SHA-256 commitment.
 */
export async function processLessonLicense(
  chain: ChainClient,
  tenantId: string,
  releaseId: string,
  jobId: string,
) {
  return withTenant(
    tenantId,
    async (db) => {
      await db.$queryRaw`SELECT id FROM lesson_plan_releases WHERE id=${releaseId}::uuid FOR UPDATE`;
      const release = await db.lessonPlanRelease.findUniqueOrThrow({ where: { id: releaseId } });
      const license = readLessonLicense(release.licensing);
      if (!license || license.jobId !== jobId || ['active', 'revoked'].includes(license.status))
        return { skipped: true };
      if (!release.reviewed) throw new Error('Only reviewed lesson releases may be licensed');
      if (
        license.chainId !== 43113 ||
        license.contractAddress.toLowerCase() !== chain.contractAddress.toLowerCase()
      )
        throw new Error(
          'Lesson licence registry configuration changed; use the original registry to reconcile this request',
        );
      // Exhaustive lookup, rather than a recent-token window: a crash can leave a token
      // unrecorded for any length of time. Never mint twice because it aged out of a window.
      const token = license.tokenId
        ? BigInt(license.tokenId)
        : await chain.findTokenForAsset(license.identity, Number.MAX_SAFE_INTEGER);
      let state: LessonLicense = { ...license, error: undefined };
      if (license.intent !== 'public') {
        if (token) {
          const record = await chain.getLicense(token);
          if (!record || record.assetId !== license.identity)
            throw new Error('Licence identity could not be verified for withdrawal');
          if (!record.revoked) {
            const revoked = await chain.revoke(
              token,
              'Author withdrew public access to this lesson release',
            );
            state.revokedTxHash = revoked.txHash;
          }
          state.tokenId = token.toString();
        }
        state.status = 'revoked';
      } else {
        if (release.visibility !== 'private')
          throw new Error('A pending lesson licence must remain private until confirmation');
        if (token) {
          const record = await chain.getLicense(token);
          if (
            !record ||
            record.revoked ||
            record.assetId !== license.identity ||
            record.ipfsCid !== `sha256:${license.contentHash.slice(2)}` ||
            record.licenseTermsHash !== license.termsHash
          )
            throw new Error('Existing lesson token does not match this release and licence terms');
          state = {
            ...state,
            tokenId: token.toString(),
            txHash: state.txHash ?? null,
            mintedAt: new Date(Number(record.mintedAt) * 1000).toISOString(),
          };
        } else {
          const minted = await chain.mint({
            assetId: license.identity,
            ipfsCid: `sha256:${license.contentHash.slice(2)}`,
            licenseTermsHash: license.termsHash as `0x${string}`,
          });
          state = {
            ...state,
            tokenId: minted.tokenId.toString(),
            txHash: minted.txHash,
            blockNumber: minted.blockNumber.toString(),
            recipient: minted.recipient,
            mintedAt: new Date().toISOString(),
          };
        }
        const record = await chain.getLicense(BigInt(state.tokenId!));
        if (
          !record ||
          record.revoked ||
          record.assetId !== license.identity ||
          record.ipfsCid !== `sha256:${license.contentHash.slice(2)}` ||
          record.licenseTermsHash !== license.termsHash
        )
          throw new Error('Minted lesson licence does not match the reviewed release');
        if (!record.metadataSet) {
          const origin = (process.env.PUBLIC_WEB_ORIGIN ?? 'https://localhost').replace(/\/$/, '');
          await chain.setMetadataCid(
            BigInt(state.tokenId!),
            `${origin}/api/v1/learning/lesson-licenses/${releaseId}?identity=${encodeURIComponent(state.identity)}`,
          );
        }
        state.status = 'active';
      }
      const updated = await db.lessonPlanRelease.update({
        where: { id: releaseId },
        data: {
          visibility: state.status === 'active' ? 'public' : state.intent,
          licensing: json(state),
        },
      });
      await syncLessonListing(db, updated);
      await recordAudit(
        {
          action: state.status === 'active' ? 'lesson.license_confirmed' : 'lesson.license_revoked',
          entityType: 'lesson-release',
          entityId: releaseId,
          actorLabel: 'worker:chain-license',
          afterState: {
            status: state.status,
            tokenId: state.tokenId ?? null,
            contentHash: state.contentHash,
            licenseType: state.licenseType,
          },
          txHash: state.revokedTxHash ?? state.txHash ?? undefined,
        },
        db,
      );
      return {
        releaseId,
        status: state.status,
        tokenId: state.tokenId ?? null,
        txHash: state.txHash ?? null,
      };
    },
    { timeoutMs: 180_000 },
  );
}

export async function failLessonLicense(
  tenantId: string,
  releaseId: string,
  jobId: string,
  terminal: boolean,
) {
  await withTenant(tenantId, async (db) => {
    await db.$queryRaw`SELECT id FROM lesson_plan_releases WHERE id=${releaseId}::uuid FOR UPDATE`;
    const release = await db.lessonPlanRelease.findUnique({ where: { id: releaseId } });
    const state = readLessonLicense(release?.licensing);
    if (!state || state.jobId !== jobId || ['active', 'revoked'].includes(state.status)) return;
    await db.lessonPlanRelease.update({
      where: { id: releaseId },
      data: {
        licensing: json({
          ...state,
          status: terminal && state.intent === 'public' ? 'failed' : state.status,
          error: terminal
            ? 'The licence transaction could not finish. Retry to reconcile its on-chain status.'
            : 'Waiting to retry the licence transaction.',
        }),
      },
    });
  });
}
