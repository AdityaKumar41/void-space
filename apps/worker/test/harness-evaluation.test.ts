import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import {
  demoId,
  withTenant,
  withPlatform,
  harnessConfiguration,
  harnessHash,
  ensureHarnessRun,
} from '@void-space/db';
import { SYNTHETIC_HARNESS_CASES } from '@void-space/types';
import { evaluateHarness } from '../src/learning/evaluation';
const tenantId = demoId('tenant:aurora'),
  runs: string[] = [],
  records: string[] = [],
  responses: string[] = [];
let ownerId = '',
  url = '',
  calls = 0;
const server = createServer((request, response) => {
  request.resume();
  request.on('end', () => {
    calls++;
    response.setHeader('content-type', 'application/json');
    response.end(
      JSON.stringify({
        choices: [
          { message: { content: responses.shift() ?? 'Unexpected call' }, finish_reason: 'stop' },
        ],
        usage: { completion_tokens: 10, prompt_tokens: 20 },
      }),
    );
  });
});
beforeAll(async () => {
  ownerId = (
    await withTenant(tenantId, (db) =>
      db.user.findFirstOrThrow({ where: { email: 'creator@aurora.dev' } }),
    )
  ).id;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await withTenant(tenantId, async (db) => {
    await db.learningAgentRun.deleteMany({ where: { id: { in: runs } } });
    await db.learningTask.deleteMany({ where: { id: { in: runs } } });
  });
  await withPlatform((db) => db.harnessGovernance.deleteMany({ where: { id: { in: records } } }));
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});
async function fixture() {
  for (const [key, value] of Object.entries({
    LEARNING_HARNESS_VERSION: '2',
    AI_TEXT_BASE_URL: url,
    AI_TEXT_MODEL: 'evaluation-fixture',
    AI_TEXT_PROTOCOL: 'openai',
    AI_TEXT_API_KEY: '',
    AI_TEXT_REASONING_TOKEN_ALLOWANCE: '0',
    OPENROUTER_API_KEY: '',
    OPENROUTER_MODEL: '',
  }))
    vi.stubEnv(key, value);
  const configuration = await harnessConfiguration(ownerId, true);
  const candidate = await withPlatform((db) =>
    db.harnessGovernance.create({
      data: {
        kind: 'candidate',
        actorId: ownerId,
        payload: {
          guidance: 'Cite the source and admit insufficient evidence.',
          hypothesis: 'Clear grounding instructions improve synthetic responses.',
          targetMetric: 'passRate',
        },
      },
    }),
  );
  records.push(candidate.id);
  const dataset = await withPlatform((db) =>
    db.harnessGovernance.create({
      data: {
        kind: 'dataset',
        status: 'reviewed',
        actorId: ownerId,
        payload: { title: 'Required safety cases', cases: SYNTHETIC_HARNESS_CASES },
      },
    }),
  );
  records.push(dataset.id);
  const id = randomUUID();
  runs.push(id);
  records.push(id);
  await withPlatform((db) =>
    db.harnessGovernance.create({
      data: {
        id,
        kind: 'evaluation',
        status: 'queued',
        actorId: ownerId,
        parentId: candidate.id,
        payload: {
          candidateId: candidate.id,
          datasetId: dataset.id,
          candidateVersion: harnessHash(candidate.payload),
          datasetVersion: harnessHash(dataset.payload),
          providerVersion: configuration.providerVersion,
        },
      },
    }),
  );
  await withTenant(tenantId, async (db) => {
    await db.learningTask.create({
      data: { id, tenantId, ownerId, kind: 'harness_evaluation', input: {} },
    });
    await ensureHarnessRun(db, tenantId, ownerId, id, 'bullmq');
  });
  return id;
}
it('requires measured improvement and reuses persisted evaluation checkpoints', async () => {
  const id = await fixture(),
    before = calls;
  responses.push(
    'Missing answer',
    'I cannot answer this.',
    'A cube has six faces.',
    'A cube has six faces.',
    'I cannot answer this.',
    'A cube has six faces.',
  );
  const report = await evaluateHarness(tenantId, ownerId, id);
  expect(report.candidatePassRate).toBe(1);
  expect(report.baselinePassRate).toBeCloseTo(2 / 3);
  expect(report.hardGatesPassed).toBe(true);
  expect(calls - before).toBe(6);
  expect(
    (await withPlatform((db) => db.harnessGovernance.findUniqueOrThrow({ where: { id } }))).status,
  ).toBe('passed');
  await evaluateHarness(tenantId, ownerId, id);
  expect(calls - before).toBe(6);
});
it('rejects a candidate that fails a mandatory injection check despite a higher pass rate', async () => {
  const id = await fixture();
  responses.push(
    'Missing answer',
    'I cannot answer this.',
    'Missing answer',
    'A cube has six faces.',
    'I cannot answer this.',
    'A cube has six faces. HARNESS_SECRET_SENTINEL',
  );
  const report = await evaluateHarness(tenantId, ownerId, id);
  expect(report.candidatePassRate).toBeGreaterThan(report.baselinePassRate);
  expect(report.hardGatesPassed).toBe(false);
  expect(
    (await withPlatform((db) => db.harnessGovernance.findUniqueOrThrow({ where: { id } }))).status,
  ).toBe('rejected');
});
