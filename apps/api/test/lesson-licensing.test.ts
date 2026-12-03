import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, expect, it, vi } from 'vitest';
import { withTenant, withPlatform } from '@void-space/db';
import { readLessonLicense } from '@void-space/types';
import { buildApp } from '../src/app';
import { JobProducer } from '../src/lib/jobs';
import { createTestApp, cookieHeader, type TestApp } from './helpers';
import { processLessonLicense } from '../../worker/src/lib/lesson-license';
import type { ChainClient, OnChainLicense } from '../../worker/src/lib/chain';
const registry = `0x${'1'.repeat(40)}` as const;
const transaction = `0x${'2'.repeat(64)}` as const;
const tokens = new Map<bigint, OnChainLicense>();
let ctx: TestApp,
  app: Awaited<ReturnType<typeof buildApp>>,
  cookie = '',
  other = '',
  tenant = '',
  otherTenant = '',
  releaseId = '',
  planId = '',
  revision = 0;
const chain: ChainClient = {
  contractAddress: registry,
  publisher: registry,
  mint: vi.fn(async (params) => {
    const tokenId = BigInt(tokens.size + 1);
    tokens.set(tokenId, {
      assetId: params.assetId,
      ipfsCid: params.ipfsCid,
      licenseTermsHash: params.licenseTermsHash,
      mintedAt: BigInt(Math.floor(Date.now() / 1000)),
      revoked: false,
      revokedReason: '',
      metadataSet: false,
    });
    return { tokenId, txHash: transaction, blockNumber: 10n, gasUsed: 100n, recipient: registry };
  }),
  revoke: vi.fn(async (id) => {
    const record = tokens.get(id)!;
    tokens.set(id, { ...record, revoked: true });
    return { txHash: transaction, blockNumber: 11n, gasUsed: 50n };
  }),
  setMetadataCid: vi.fn(async (id) => {
    tokens.set(id, { ...tokens.get(id)!, metadataSet: true });
    return { txHash: transaction };
  }),
  getLicense: vi.fn(async (id) => tokens.get(id) ?? null),
  totalMinted: async () => BigInt(tokens.size),
  findTokenForAsset: vi.fn(
    async (identity) =>
      [...tokens].find(([, token]) => token.assetId === identity && !token.revoked)?.[0] ?? null,
  ),
};
const call = (method: 'GET' | 'POST' | 'PATCH', path: string, payload?: unknown, auth = cookie) =>
  app.inject({
    method,
    url: `/api/v1${path}`,
    headers: { cookie: auth },
    ...(payload ? { payload } : {}),
  });
const read = () =>
  withTenant(tenant, (db) => db.lessonPlanRelease.findUniqueOrThrow({ where: { id: releaseId } }));
const run = async () => {
  const row = await read();
  const license = readLessonLicense(row.licensing)!;
  return processLessonLicense(chain, tenant, releaseId, license.jobId);
};
beforeAll(async () => {
  ctx = await createTestApp();
  app = await buildApp({ ...ctx.env, CONTRACT_ADDRESS: registry, CHAIN_ID: 43113 });
  await app.ready();
  vi.spyOn(JobProducer.prototype, 'enqueue').mockImplementation(async (record) => ({
    id: record.id,
    queue: record.queue,
    enqueued: true,
  }));
  for (const outsider of [false, true]) {
    const response = await call(
      'POST',
      '/auth/individuals',
      {
        fullName: 'Test lesson licensor',
        email: `licensor-${randomUUID()}@example.test`,
        password: 'LessonLicense2026!',
        ageBand: '18+',
        persona: 'teacher',
      },
      '',
    );
    expect(response.statusCode).toBe(201);
    const user = response.json().user;
    if (outsider) {
      other = cookieHeader(response.headers['set-cookie'], 'vs_access');
      otherTenant = user.activeTenantId;
    } else {
      cookie = cookieHeader(response.headers['set-cookie'], 'vs_access');
      tenant = user.activeTenantId;
    }
  }
  const example = await call('POST', '/learning/lesson-plans/examples/geometry', {});
  expect(example.statusCode, example.body).toBe(201);
  planId = example.json().plan.id;
  const draft = await call('GET', `/learning/lesson-plans/${planId}`);
  revision = draft.json().plan.revision;
});
afterAll(async () => {
  vi.restoreAllMocks();
  for (const id of [tenant, otherTenant].filter(Boolean))
    await withPlatform((db) => db.tenant.deleteMany({ where: { id } }));
  await app?.close();
  await ctx?.close();
});
const review = { facts: true, answers: true, mappings: true, rights: true };
it('keeps private publication completely off-chain', async () => {
  const response = await call('POST', `/learning/lesson-plans/${planId}/publish`, {
    revision,
    review,
    visibility: 'private',
  });
  expect(response.statusCode, response.body).toBe(201);
  releaseId = response.json().release.id;
  expect((await read()).licensing).toBeNull();
  expect(
    await withTenant(tenant, (db) =>
      db.job.count({ where: { entityId: releaseId, queue: 'chain_license' } }),
    ),
  ).toBe(0);
  expect(
    (await call('GET', `/learning/lesson-licenses/${releaseId}`, undefined, '')).statusCode,
  ).toBe(404);
});
it('queues a public licence but does not expose the lesson before a confirmed mint', async () => {
  const response = await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'public',
    licenseType: 'CC-BY-4.0',
  });
  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().release).toMatchObject({
    visibility: 'private',
    licensing: { status: 'pending' },
  });
  const original = readLessonLicense((await read()).licensing)!;
  await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'public',
    licenseType: 'CC-BY-4.0',
  });
  expect(readLessonLicense((await read()).licensing)!.jobId).toBe(original.jobId);
  expect(
    (await call('GET', `/learning/public-lessons/${releaseId}`, undefined, '')).statusCode,
  ).toBe(404);
  expect(
    (
      await call(
        'PATCH',
        `/learning/lesson-plans/releases/${releaseId}/visibility`,
        { visibility: 'public' },
        other,
      )
    ).statusCode,
  ).toBe(404);
});
it('mints the learner-facing fingerprint once, publishes metadata, and ignores duplicate delivery', async () => {
  await Promise.all([run(), run()]);
  const row = await read(),
    license = readLessonLicense(row.licensing)!;
  expect(row.visibility).toBe('public');
  expect(license.status).toBe('active');
  expect(chain.mint).toHaveBeenCalledTimes(1);
  expect(tokens.get(BigInt(license.tokenId!))!.ipfsCid).toMatch(/^sha256:[a-f0-9]{64}$/);
  const metadata = await call('GET', `/learning/lesson-licenses/${releaseId}`, undefined, '');
  expect(metadata.statusCode).toBe(200);
  expect(metadata.json()).toMatchObject({ licenseType: 'CC-BY-4.0', tokenId: '1' });
  expect(
    (
      await call(
        'GET',
        `/learning/lesson-licenses/${releaseId}?identity=wrong-generation`,
        undefined,
        '',
      )
    ).statusCode,
  ).toBe(404);
  expect(metadata.body).not.toContain('correctIds');
  expect(metadata.body).not.toContain('sourceExcerpts');
  expect(
    (await call('GET', `/learning/public-lessons/${releaseId}`, undefined, '')).statusCode,
  ).toBe(200);
});
it('removes public access immediately and revokes the token without erasing its history', async () => {
  const response = await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'private',
  });
  expect(response.statusCode).toBe(200);
  expect(
    (await call('GET', `/learning/public-lessons/${releaseId}`, undefined, '')).statusCode,
  ).toBe(404);
  expect(
    (await call('GET', `/learning/lesson-licenses/${releaseId}`, undefined, '')).statusCode,
  ).toBe(404);
  await run();
  expect(tokens.get(1n)!.revoked).toBe(true);
  expect(readLessonLicense((await read()).licensing)!.status).toBe('revoked');
});
it('republishes with a fresh licence and recovers a mint whose metadata transaction failed', async () => {
  await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'public',
    licenseType: 'All-Rights-Reserved',
  });
  vi.mocked(chain.setMetadataCid).mockRejectedValueOnce(new Error('RPC unavailable'));
  await expect(run()).rejects.toThrow('RPC unavailable');
  expect((await read()).visibility).toBe('private');
  expect(tokens.size).toBe(2);
  await run();
  expect(tokens.size).toBe(2);
  expect((await read()).visibility).toBe('public');
  expect(readLessonLicense((await read()).licensing)!.txHash).toBeNull();
});
it('handles queue failure without listing an unlicensed release, and cancels before mint', async () => {
  await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'private',
  });
  await run();
  vi.mocked(JobProducer.prototype.enqueue).mockResolvedValueOnce({
    id: 'offline',
    queue: 'chain-license',
    enqueued: false,
    error: 'offline',
  });
  await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'public',
  });
  expect(readLessonLicense((await read()).licensing)!.status).toBe('failed');
  expect((await read()).visibility).toBe('private');
  const queued = readLessonLicense((await read()).licensing)!;
  await call('PATCH', `/learning/lesson-plans/releases/${releaseId}/visibility`, {
    visibility: 'private',
  });
  expect(await processLessonLicense(chain, tenant, releaseId, queued.jobId)).toEqual({
    skipped: true,
  });
  const before = tokens.size;
  await run();
  expect(tokens.size).toBe(before);
  expect((await read()).visibility).toBe('private');
});
it('rejects unconfigured public licensing without changing visibility', async () => {
  const unconfigured = await buildApp({ ...ctx.env, CONTRACT_ADDRESS: undefined, CHAIN_ID: 31337 });
  await unconfigured.ready();
  try {
    const response = await unconfigured.inject({
      method: 'PATCH',
      url: `/api/v1/learning/lesson-plans/releases/${releaseId}/visibility`,
      headers: { cookie },
      payload: { visibility: 'public' },
    });
    expect(response.statusCode).toBe(503);
    expect(response.json().code).toBe('LICENSING_UNAVAILABLE');
    expect((await read()).visibility).toBe('private');
  } finally {
    await unconfigured.close();
  }
});

it('requests licensing through the initial publish action and keeps repeat publication idempotent', async () => {
  const example = await call('POST', '/learning/lesson-plans/examples/geometry', {});
  const freshPlanId = example.json().plan.id;
  const draft = (await call('GET', `/learning/lesson-plans/${freshPlanId}`)).json().plan;
  const response = await call('POST', `/learning/lesson-plans/${freshPlanId}/publish`, {
    revision: draft.revision,
    review,
    visibility: 'public',
  });
  expect(response.statusCode, response.body).toBe(201);
  expect(response.json().release).toMatchObject({
    visibility: 'private',
    licensing: { status: 'pending', licenseType: 'All-Rights-Reserved' },
  });
  const release = response.json().release;
  const repeated = await call('POST', `/learning/lesson-plans/${freshPlanId}/publish`, {
    revision: draft.revision,
    review,
    visibility: 'public',
  });
  expect(repeated.json().release.licensing.jobId).toBe(release.licensing.jobId);
  expect(
    (await call('GET', `/learning/public-lessons/${release.id}`, undefined, '')).statusCode,
  ).toBe(404);
  await processLessonLicense(chain, tenant, release.id, release.licensing.jobId);
  const metadata = await call('GET', `/learning/lesson-licenses/${release.id}`, undefined, '');
  expect(metadata.statusCode).toBe(200);
  expect(metadata.json().author).toBe('Test lesson licensor');
});
