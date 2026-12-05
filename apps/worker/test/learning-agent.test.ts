import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { withTenant, demoId } from '@void-space/db';
import { lessonTemplate } from '@void-space/types';
import type { Job } from 'bullmq';
import { createLearningProcessor } from '../src/processors/learning';
import { processLearningAgent } from '../src/learning/agent';
import { finalizeLearningFailure } from '../src/learning/durable';
const tenant = demoId('tenant:aurora');
let owner = '',
  url = '',
  sourceId = '';
const threadIds: string[] = [],
  taskIds: string[] = [],
  jobIds: string[] = [],
  planIds: string[] = [],
  responses: unknown[] = [],
  requests: unknown[] = [];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const payload = JSON.parse(body);
    requests.push(payload);
    const next = responses.shift();
    if (next && typeof next === 'object' && 'imageData' in next) {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ data: [{ b64_json: next.imageData }] }));
      return;
    }
    const content =
      next && typeof next === 'object' && 'labels' in next && !payload.response_format
        ? `Here are the proposed labels:\n\`\`\`json\n${JSON.stringify(next)}\n\`\`\``
        : JSON.stringify(next);
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        choices: [{ message: { content }, finish_reason: 'stop' }],
        model: 'local-agent-test',
      }),
    );
  });
});
const config = () => ({
  AI_TEXT_BASE_URL: url,
  AI_TEXT_MODEL: 'local-agent-test',
  AI_TEXT_PROTOCOL: 'openai' as const,
});
beforeEach(() => {
  responses.length = 0;
});
beforeAll(async () => {
  owner = await withTenant(
    tenant,
    async (db) => (await db.user.findFirstOrThrow({ where: { email: 'creator@aurora.dev' } })).id,
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  sourceId = (
    await withTenant(tenant, (db) =>
      db.learningSource.create({
        data: {
          tenantId: tenant,
          ownerId: owner,
          title: 'Reviewed electrical notes',
          mime: 'text/plain',
          passages: [
            {
              id: 'p1',
              page: 1,
              text: 'A switch can open a circuit, interrupting the current path.',
            },
          ],
        },
      }),
    )
  ).id;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  const images = await withTenant(tenant, (db) =>
    db.learningSource.findMany({
      where: {
        ownerId: owner,
        mime: 'image/png',
        OR: taskIds.map((id) => ({ metadata: { path: ['runId'], equals: id } })),
      },
    }),
  );
  const { deleteLearningFile } = await import('@void-space/db');
  for (const image of images) {
    if (image.storagePath)
      await deleteLearningFile(image.storagePath, process.env.STAGING_DIR ?? '.staging');
  }
  await withTenant(tenant, async (db) => {
    await db.job.deleteMany({ where: { id: { in: jobIds } } });
    await db.lessonPlan.deleteMany({ where: { id: { in: planIds } } });
    await db.learningSource.deleteMany({ where: { id: { in: images.map((image) => image.id) } } });
    await db.learningThread.deleteMany({ where: { id: { in: threadIds } } });
    await db.learningAgentRun.deleteMany({ where: { id: { in: taskIds } } });
    await db.learningTask.deleteMany({ where: { id: { in: taskIds } } });
    if (sourceId) await db.learningSource.deleteMany({ where: { id: sourceId } });
  });
});
async function fixture(sourceIds: string[] = []) {
  const taskId = randomUUID();
  taskIds.push(taskId);
  const thread = await withTenant(tenant, (db) =>
    db.learningThread.create({
      data: {
        tenantId: tenant,
        ownerId: owner,
        title: 'Agent unit flow',
        messages: [{ role: 'user', content: 'Create a lesson', taskId }],
      },
    }),
  );
  threadIds.push(thread.id);
  await withTenant(tenant, (db) =>
    db.learningTask.create({
      data: { id: taskId, tenantId: tenant, ownerId: owner, kind: 'agent_turn', input: {} },
    }),
  );
  return {
    taskId,
    input: {
      threadId: thread.id,
      messages: [{ role: 'user', content: 'Create a lesson' }],
      context: {
        message: 'Create a 30-minute lesson about electricity',
        durationMinutes: 30,
        audience: 'Learners aged 13+',
        sourceIds,
      },
    },
  };
}
describe('personal agent invokes bounded learning tools', () => {
  it('preserves the actual recovery reason and stops working indicators when retries finish', async () => {
    const f = await fixture();
    const error =
      'The AI provider did not return a complete valid draft. No changes were applied. Retry or continue editing manually.';
    await withTenant(tenant, (db) =>
      db.learningTask.update({
        where: { id: f.taskId },
        data: {
          status: 'queued',
          error,
          progress: [
            { id: 'tool-label_model', label: 'Examining model components', status: 'working' },
          ],
        },
      }),
    );
    await finalizeLearningFailure({ tenantId: tenant, taskId: f.taskId, ownerId: owner });
    const failed = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: f.taskId } }),
    );
    expect(failed.status).toBe('failed');
    expect(failed.error).toBe(error);
    expect(failed.progress).toEqual([expect.objectContaining({ status: 'failed' })]);
    await withTenant(tenant, (db) =>
      db.learningTask.update({
        where: { id: f.taskId },
        data: { status: 'cancelled', error: null },
      }),
    );
    await finalizeLearningFailure({ tenantId: tenant, taskId: f.taskId, ownerId: owner });
    expect(
      (
        await withTenant(tenant, (db) =>
          db.learningTask.findUniqueOrThrow({ where: { id: f.taskId } }),
        )
      ).status,
    ).toBe('cancelled');
  });
  it('keeps annotation requests out of lesson creation and preserves unselected pins', async () => {
    const f = await fixture();
    const modelId = randomUUID();
    const other = {
      id: 'unchanged',
      meshKey: 'mesh-0',
      label: 'Other pin',
      explanation: 'Existing reviewed explanation.',
      position: [0.2, 0.3, 0.1],
      confidence: 'named',
    };
    responses.push(
      { message: 'I will revise this annotation.', action: 'create_lesson' },
      {
        labels: [
          {
            id: 'selected',
            meshKey: 'mesh-0',
            label: 'Revised surface',
            explanation: 'A revised explanation for the selected pin.',
            position: [0.1, 0.1, 0.2],
            confidence: 'named',
          },
        ],
      },
    );
    const result = await processLearningAgent(
      tenant,
      f.taskId,
      owner,
      {
        ...f.input,
        context: {
          ...f.input.context,
          annotationWorkspace: true,
          selectedAnnotationId: 'selected',
          privateModelId: modelId,
          model: {
            id: modelId,
            title: 'Synthetic cube',
            metadata: {
              revision: 12,
              parts: [{ key: 'mesh-0', name: 'Cube' }],
              labels: [{ ...other, id: 'selected' }, other],
            },
          },
        },
      },
      config(),
    );
    expect(result.planId).toBeUndefined();
    expect(result.modelRevision).toBe(12);
    expect(result.labels).toEqual([
      expect.objectContaining({ id: 'selected', label: 'Revised surface' }),
      other,
    ]);
    expect(JSON.stringify(requests.at(-1))).toContain('existingAnnotations');
  });
  it('requests machine-readable label proposals rather than accepting fenced prose', async () => {
    const f = await fixture();
    const modelId = randomUUID();
    const input = {
      ...f.input,
      context: {
        ...f.input.context,
        privateModelId: modelId,
        model: {
          id: modelId,
          title: 'Synthetic sphere',
          metadata: { parts: [{ key: 'mesh-0', name: 'Sphere' }] },
        },
      },
    };
    responses.push(
      { message: 'I will propose labels.', action: 'label_model' },
      {
        labels: [
          {
            id: 'surface',
            meshKey: 'mesh-0',
            label: 'Sphere surface',
            explanation: 'Confirm this geometric surface before sharing.',
            position: [0, 0, 0],
            confidence: 'named',
          },
        ],
      },
    );
    const result = await processLearningAgent(tenant, f.taskId, owner, input, config());
    expect(result.labels).toHaveLength(1);
    expect(result.modelId).toBe(modelId);
    expect(requests.at(-1)).toMatchObject({ response_format: { type: 'json_object' } });
  });

  it('creates a real private lesson from chat exactly once', async () => {
    const f = await fixture();
    responses.push(
      {
        message: 'I will prepare a lesson.',
        action: 'create_lesson',
        topic: 'Electricity',
        durationMinutes: 30,
        audience: 'Learners aged 13+',
      },
      lessonTemplate({
        topic: 'Electricity',
        audience: 'Learners aged 13+',
        durationMinutes: 30,
        instructions: '',
        sourceIds: [],
      }),
    );
    const result = await processLearningAgent(tenant, f.taskId, owner, f.input, config());
    planIds.push(result.planId as string);
    expect(result.planId).toBeTruthy();
    const task = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: f.taskId } }),
    );
    expect(task.progress).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'context', status: 'complete' }),
        expect.objectContaining({ id: 'understand', status: 'complete' }),
        expect.objectContaining({ id: 'tool-create_lesson', status: 'complete' }),
        expect.objectContaining({ id: 'write', status: 'complete' }),
        expect.objectContaining({ id: 'check', status: 'complete' }),
      ]),
    );
    expect((task.progress as { status: string }[]).some((s) => s.status === 'working')).toBe(false);
    const usage = (task.progress as { id: string; usage?: Record<string, unknown> }[]).find(
      (s) => s.id === 'usage-coordinator',
    )!.usage!;
    expect(Object.keys(usage).sort()).toEqual(['inputTokens', 'model', 'outputTokens', 'provider']);

    const count = requests.length;
    const repeat = await processLearningAgent(tenant, f.taskId, owner, f.input, config());
    expect(repeat.planId).toBe(result.planId);
    expect(requests.length).toBe(count);
    const thread = await withTenant(tenant, (db) =>
      db.learningThread.findUniqueOrThrow({ where: { id: f.input.threadId } }),
    );
    expect(thread.messages as unknown[]).toHaveLength(2);
  });
  it('grounds ordinary attached-source replies in actual private passages and validates citations', async () => {
    const f = await fixture([sourceId]);
    responses.push({
      message: 'A switch opens the circuit and interrupts the current path.',
      action: 'respond',
      citations: [{ sourceId, passageId: 'p1' }],
    });
    const result = await processLearningAgent(tenant, f.taskId, owner, f.input, config());
    expect(result.sources).toMatchObject([{ title: 'Reviewed electrical notes', page: 1 }]);
    expect(JSON.stringify(requests.at(-1))).toContain('interrupting the current path');
    const invalid = await fixture([sourceId]);
    responses.push({
      message: 'An invented claim',
      action: 'respond',
      citations: [{ sourceId, passageId: 'fake' }],
    });
    await expect(
      processLearningAgent(tenant, invalid.taskId, owner, invalid.input, config()),
    ).rejects.toThrow('valid response');
  });
  it('cannot turn generated tool names into publication or arbitrary actions', async () => {
    const f = await fixture();
    responses.push({ message: 'Publish everything', action: 'publish' });
    await expect(processLearningAgent(tenant, f.taskId, owner, f.input, config())).rejects.toThrow(
      'valid response',
    );
  });
  it('distinguishes retryable and terminal tool failures, then resumes real progress', async () => {
    const run = createLearningProcessor({
      textAi: config(),
      stagingDir: '/private/tmp/void-progress-tests',
    });
    async function queued(attempts: number) {
      const f = await fixture(),
        jobId = randomUUID();
      jobIds.push(jobId);
      await withTenant(tenant, async (db) => {
        await db.learningTask.update({ where: { id: f.taskId }, data: { input: f.input } });
        await db.job.create({
          data: {
            id: jobId,
            tenantId: tenant,
            queue: 'learning',
            maxAttempts: attempts,
            payload: { taskId: f.taskId },
          },
        });
      });
      return {
        taskId: f.taskId,
        job: {
          id: jobId,
          data: { tenantId: tenant, taskId: f.taskId },
          opts: { attempts },
          attemptsMade: 0,
        } as Job<{ tenantId: string; taskId: string }>,
      };
    }
    const retry = await queued(2);
    responses.push({ message: 'Invalid action', action: 'publish' });
    await expect(run(retry.job)).rejects.toThrow('valid response');
    let task = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: retry.taskId } }),
    );
    expect(task.status).toBe('queued');
    expect(task.progress).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'understand', status: 'working' })]),
    );
    retry.job.attemptsMade = 1;
    responses.push({ message: 'Tell me what you would like to learn.', action: 'respond' });
    await run(retry.job);
    task = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: retry.taskId } }),
    );
    expect(task.status).toBe('completed');
    expect((task.progress as { status: string }[]).every((s) => s.status === 'complete')).toBe(
      true,
    );
    const terminal = await queued(1);
    responses.push({ message: 'Invalid action', action: 'publish' });
    await expect(run(terminal.job)).rejects.toThrow('valid response');
    task = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: terminal.taskId } }),
    );
    expect(task.status).toBe('failed');
    expect(task.progress).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'understand', status: 'failed' })]),
    );
  });
  it('finishes tool progress when a durable action checkpoint is replayed', async () => {
    const f = await fixture();
    responses.push(
      { message: 'Prepare a lesson.', action: 'create_lesson', topic: 'Checkpoint study' },
      lessonTemplate({
        topic: 'Checkpoint study',
        audience: 'Learners aged 13+',
        durationMinutes: 30,
        instructions: '',
        sourceIds: [],
      }),
    );
    const cache = new Map<string, unknown>();
    let interrupted = false;
    const checkpoint = async <T>(id: string, execute: () => Promise<T>): Promise<T> => {
      if (cache.has(id)) return cache.get(id) as T;
      const result = await execute();
      cache.set(id, result);
      if (id === 'action-create_lesson' && !interrupted) {
        interrupted = true;
        throw new Error('Synthetic checkpoint replay');
      }
      return result;
    };
    await expect(
      processLearningAgent(tenant, f.taskId, owner, f.input, config(), checkpoint),
    ).rejects.toThrow('Synthetic checkpoint replay');
    const result = await processLearningAgent(
      tenant,
      f.taskId,
      owner,
      f.input,
      config(),
      checkpoint,
    );
    planIds.push(result.planId as string);
    const task = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: f.taskId } }),
    );
    expect(task.status).toBe('completed');
    expect((task.progress as { status: string }[]).every((s) => s.status === 'complete')).toBe(
      true,
    );
  });
  it('preserves conversations when AI is unavailable', async () => {
    const f = await fixture();
    await expect(processLearningAgent(tenant, f.taskId, owner, f.input, {})).rejects.toThrow(
      'conversation and attachments are saved',
    );
    const thread = await withTenant(tenant, (db) =>
      db.learningThread.findUniqueOrThrow({ where: { id: f.input.threadId } }),
    );
    expect(thread.messages as unknown[]).toHaveLength(1);
  });
  it.each([false, true])(
    'creates complete model lessons even when the planner omits annotations (explicit=%s)',
    async (explicit) => {
      const f = await fixture();
      const modelId = randomUUID();
      const input = {
        ...f.input,
        context: {
          ...f.input.context,
          privateModelId: modelId,
          model: {
            id: modelId,
            title: 'Synthetic sphere',
            metadata: { parts: [{ key: 'mesh-0', name: 'Sphere' }] },
          },
        },
      };
      responses.push(
        {
          message: 'Prepare both drafts.',
          action: 'create_lesson',
          ...(explicit ? { additionalActions: ['label_model'] } : {}),
          topic: 'Sphere study',
        },
        {
          title: 'Sphere study',
          summary: 'Explore the curved surface of a synthetic sphere.',
          audience: 'Learners aged 13+',
          durationMinutes: 30,
          objectives: ['Describe a curved surface'],
          sections: ['introduction', 'explanation', 'exploration', 'quiz', 'recap'].map(
            (kind, i) => ({
              id: `section_${i}`,
              kind,
              title: `Sphere section ${i + 1}`,
              minutes: 5,
              body: 'Explore the sphere and observe its continuous curved surface.',
              notes: '',
              sourceRefs: [],
              ...(kind === 'quiz'
                ? {
                    quiz: {
                      prompt: 'Which surface describes a sphere?',
                      choices: [
                        { id: 'curved', label: 'Curved' },
                        { id: 'flat', label: 'Flat faces' },
                      ],
                      correctIds: ['curved'],
                      explanation: 'A sphere has a curved surface.',
                    },
                  }
                : {}),
            }),
          ),
        },
        {
          labels: [
            {
              id: 'surface',
              meshKey: 'mesh-0',
              label: 'Sphere surface',
              explanation: 'A curved surface for synthetic study.',
              position: [0, 0, 0],
              confidence: 'named',
            },
          ],
        },
      );
      const result = await processLearningAgent(tenant, f.taskId, owner, input, config());
      planIds.push(result.planId as string);
      expect(result.planId).toBeTruthy();
      expect(result.labels).toHaveLength(1);
      expect(result.modelId).toBe(modelId);
      const plan = await withTenant(tenant, (db) =>
        db.lessonPlan.findUniqueOrThrow({ where: { id: result.planId as string } }),
      );
      expect(
        await withTenant(tenant, (db) =>
          db.lessonPlanRelease.count({ where: { planId: plan.id } }),
        ),
      ).toBe(0);
      expect(
        (
          plan.definition as unknown as {
            sections: { activity?: { targets: { id: string; placement?: string }[] } }[];
          }
        ).sections.some((s) =>
          s.activity?.targets.some((t) => t.id === 'surface' && t.placement === 'suggested'),
        ),
      ).toBe(true);
    },
  );
  it('fences a cancelled run before a specialist can create an artifact', async () => {
    const f = await fixture();
    responses.push({
      message: 'Create a draft.',
      action: 'create_lesson',
      topic: 'Cancelled synthetic lesson',
    });
    await expect(
      processLearningAgent(tenant, f.taskId, owner, f.input, config(), async (id, execute) => {
        const value = await execute();
        if (id === 'coordinator')
          await withTenant(tenant, (db) =>
            db.learningTask.update({ where: { id: f.taskId }, data: { status: 'cancelled' } }),
          );
        return value;
      }),
    ).rejects.toThrow('Generation stopped');
    const task = await withTenant(tenant, (db) =>
      db.learningTask.findUniqueOrThrow({ where: { id: f.taskId } }),
    );
    expect(task.status).toBe('cancelled');
    expect(task.result).toBeNull();
  });
});
it('suspends v2 before content generation, persists the plan and resumes once after approval', async () => {
  const { vi } = await import('vitest');
  const { ensureHarnessRun, recordHarnessDecision } = await import('@void-space/db');
  vi.stubEnv('LEARNING_HARNESS_VERSION', '2');
  vi.stubEnv('AI_TEXT_BASE_URL', url);
  vi.stubEnv('AI_TEXT_MODEL', 'local-agent-test');
  vi.stubEnv('AI_TEXT_REASONING_TOKEN_ALLOWANCE', '0');
  vi.stubEnv('OPENROUTER_API_KEY', '');
  vi.stubEnv('OPENROUTER_MODEL', '');
  try {
    const f = await fixture([sourceId]);
    f.input.context.message = 'How many faces does the reference shape have?';
    await withTenant(tenant, async (db) => {
      await db.learningTask.update({ where: { id: f.taskId }, data: { input: f.input } });
      await ensureHarnessRun(db, tenant, owner, f.taskId, 'bullmq');
      await db.job.create({
        data: {
          id: f.taskId,
          tenantId: tenant,
          queue: 'learning',
          payload: { tenantId: tenant, taskId: f.taskId },
          maxAttempts: 1,
        },
      });
    });
    jobIds.push(f.taskId);
    responses.push({ message: 'Prepare an explanation using your source.', action: 'respond' });
    const processor = createLearningProcessor({
        textAi: config(),
        stagingDir: process.env.STAGING_DIR ?? '.staging',
      }),
      job = {
        id: f.taskId,
        data: { tenantId: tenant, taskId: f.taskId },
        opts: { attempts: 1 },
        attemptsMade: 0,
      } as Job<{ tenantId: string; taskId: string }>;
    const before = requests.length;
    expect(await processor(job)).toMatchObject({ paused: true, status: 'awaiting_approval' });
    expect(requests.length - before).toBe(1);
    const step = await withTenant(tenant, (db) =>
      db.harnessStep.findFirstOrThrow({ where: { runId: f.taskId } }),
    );
    await recordHarnessDecision(tenant, owner, f.taskId, step.id, {
      decision: 'approve',
      revision: step.revision,
      manifestHash: step.manifestHash,
      requestKey: randomUUID(),
    });
    responses.push('A cube has six faces.', { issues: [] });
    await processor(job);
    expect(requests.length - before).toBe(3);
    await processor(job);
    expect(requests.length - before).toBe(3);
    expect(
      await withTenant(tenant, (db) => db.harnessArtifact.count({ where: { runId: f.taskId } })),
    ).toBe(1);
  } finally {
    vi.unstubAllEnvs();
  }
});
it('re-enters planning authorization inside a deferred durable callback', async () => {
  const { vi } = await import('vitest'),
    { AsyncResource } = await import('node:async_hooks'),
    { ensureHarnessRun } = await import('@void-space/db'),
    { generationScope } = await import('@void-space/ai/governance'),
    { governedCheckpoint } = await import('../src/learning/harness');
  const resource = new AsyncResource('synthetic-detached-durable-callback');
  vi.stubEnv('LEARNING_HARNESS_VERSION', '2');
  try {
    const f = await fixture();
    await withTenant(tenant, (db) => ensureHarnessRun(db, tenant, owner, f.taskId, 'inngest'));
    let executions = 0;
    const checkpoint = governedCheckpoint(tenant, owner, f.taskId, async (_id, execute) =>
      resource.runInAsyncScope(execute),
    );
    const execute = async () => {
      executions++;
      return generationScope()?.mode;
    };
    expect(await checkpoint('authorization-context', execute)).toBe('planning');
    expect(await checkpoint('authorization-context', execute)).toBe('planning');
    expect(executions).toBe(1);
  } finally {
    resource.emitDestroy();
    vi.unstubAllEnvs();
  }
});
it('requires a visual choice before creating a lesson without a selected model', async () => {
  const { ensureHarnessRun } = await import('@void-space/db');
  const f = await fixture();
  const input = {
    ...f.input,
    context: { ...f.input.context, mode: 'act', visualPreference: 'ask' },
  };
  await withTenant(tenant, (db) => ensureHarnessRun(db, tenant, owner, f.taskId, 'bullmq'));
  responses.push(
    { message: 'Creating a lesson.', action: 'create_lesson', topic: 'Electricity' },
    lessonTemplate({
      topic: 'Electricity',
      audience: 'Learners aged 13+',
      durationMinutes: 30,
      sourceIds: [],
      instructions: '',
    }),
  );
  const before = requests.length;
  const result = await processLearningAgent(tenant, f.taskId, owner, input, config());
  if (typeof result.planId === 'string') planIds.push(result.planId);
  expect(result.modelSelectionRequired).toBe(true);
  expect(result.planId).toBeUndefined();
  expect(requests.length - before).toBe(1);
});
it('Plan mode asks useful questions and saves a workflow without generating a lesson', async () => {
  const { ensureHarnessRun } = await import('@void-space/db');
  const f = await fixture();
  await withTenant(tenant, (db) => ensureHarnessRun(db, tenant, owner, f.taskId, 'bullmq'));
  responses.push({
    message: 'Proposed electricity lesson workflow.',
    action: 'create_lesson',
    topic: 'Electricity',
    questions: ['What prior knowledge do learners have?', 'Which practical outcomes matter most?'],
  });
  const before = requests.length;
  const result = await processLearningAgent(
    tenant,
    f.taskId,
    owner,
    { ...f.input, context: { ...f.input.context, mode: 'plan', visualPreference: 'none' } },
    config(),
  );
  expect(result.planning).toBe(true);
  expect(result.questions).toHaveLength(2);
  expect(result.planId).toBeUndefined();
  expect(requests.length - before).toBe(1);
});
async function actFixture(visualPreference: 'none' | 'illustrations') {
  const { vi } = await import('vitest'),
    { ensureHarnessRun } = await import('@void-space/db');
  for (const [key, value] of Object.entries({
    LEARNING_HARNESS_VERSION: '2',
    AI_TEXT_BASE_URL: url,
    AI_TEXT_MODEL: 'local-agent-test',
    AI_TEXT_PROTOCOL: 'openai',
    AI_TEXT_API_KEY: '',
    AI_TEXT_REASONING_TOKEN_ALLOWANCE: '0',
    OPENROUTER_API_KEY: '',
    OPENROUTER_MODEL: '',
    AI_IMAGE_ENABLED: 'true',
    AI_IMAGE_BASE_URL: url + '/v1/images/generations',
    AI_IMAGE_MODEL: 'synthetic-images',
    AI_IMAGE_API_KEY: '',
  }))
    vi.stubEnv(key, value);
  const f = await fixture();
  const input = {
    ...f.input,
    context: {
      ...f.input.context,
      mode: 'act',
      visualPreference,
      illustrations: visualPreference === 'none' ? 'off' : 'auto',
    },
  };
  await withTenant(tenant, async (db) => {
    await db.learningTask.update({ where: { id: f.taskId }, data: { input } });
    await ensureHarnessRun(db, tenant, owner, f.taskId, 'bullmq');
    await db.job.create({
      data: {
        id: f.taskId,
        tenantId: tenant,
        queue: 'learning',
        payload: { tenantId: tenant, taskId: f.taskId },
        maxAttempts: 1,
      },
    });
  });
  jobIds.push(f.taskId);
  const job = {
    id: f.taskId,
    data: { tenantId: tenant, taskId: f.taskId },
    opts: { attempts: 1 },
    attemptsMade: 0,
  } as Job<{ tenantId: string; taskId: string }>;
  return {
    ...f,
    job,
    processor: createLearningProcessor({
      textAi: config(),
      stagingDir: process.env.STAGING_DIR ?? '.staging',
    }),
  };
}
it('Act mode generates the requested private lesson without per-step confirmation', async () => {
  const { vi } = await import('vitest');
  try {
    const f = await actFixture('none');
    responses.push(
      { message: 'Creating an electricity lesson.', action: 'create_lesson', topic: 'Electricity' },
      lessonTemplate({
        topic: 'Electricity',
        audience: 'Learners aged 13+',
        durationMinutes: 30,
        instructions: '',
        sourceIds: [],
      }),
      { issues: [] },
    );
    const result = (await f.processor(f.job)) as { planId: string };
    planIds.push(result.planId);
    expect(result.planId).toBeTruthy();
    const steps = await withTenant(tenant, (db) =>
      db.harnessStep.findMany({ where: { runId: f.taskId } }),
    );
    expect(steps.every((s) => s.status === 'succeeded')).toBe(true);
    expect(
      await withTenant(tenant, (db) => db.harnessApproval.count({ where: { runId: f.taskId } })),
    ).toBe(1);
    expect(
      await withTenant(tenant, (db) => db.harnessOutbox.count({ where: { runId: f.taskId } })),
    ).toBe(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
it('adds a generated illustration to its lesson section and reuses it on replay', async () => {
  const { vi } = await import('vitest');
  let generatedId: string | undefined;
  try {
    const sharp = (await import('sharp')).default;
    const bytes = await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#3366ff' },
    })
      .png()
      .toBuffer();
    const f = await actFixture('illustrations');
    responses.push(
      {
        message: 'Create an illustrated electricity lesson.',
        action: 'create_lesson',
        topic: 'Electricity',
        illustrationBriefs: [
          {
            sectionKind: 'explanation',
            prompt: 'Illustrate a simple open and closed electric circuit.',
            rationale: 'The comparison makes current flow easier to understand.',
          },
        ],
      },
      lessonTemplate({
        topic: 'Electricity',
        audience: 'Learners aged 13+',
        durationMinutes: 30,
        instructions: '',
        sourceIds: [],
      }),
      { issues: [] },
      { imageData: bytes.toString('base64') },
    );
    const result = (await f.processor(f.job)) as {
      planId: string;
      illustrations: { sourceId: string; sectionId: string }[];
    };
    planIds.push(result.planId);
    expect(result.illustrations).toHaveLength(1);
    const imageRequest = requests.find(
      (request) =>
        request &&
        typeof request === 'object' &&
        'model' in request &&
        request.model === 'synthetic-images',
    ) as { prompt: string };
    expect(imageRequest.prompt).toContain('No text, letters, labels');
    expect(imageRequest.prompt.length).toBeLessThanOrEqual(2000);
    generatedId = result.illustrations[0]!.sourceId;
    const plan = await withTenant(tenant, (db) =>
      db.lessonPlan.findUniqueOrThrow({ where: { id: result.planId } }),
    );
    const definition = plan.definition as unknown as {
      sourceIds: string[];
      sections: { id: string; activity?: { scene: { kind: string; imageSourceId?: string } } }[];
    };
    expect(definition.sourceIds).toContain(generatedId);
    expect(
      definition.sections.find((s) => s.id === result.illustrations[0]!.sectionId)?.activity?.scene,
    ).toMatchObject({ kind: 'diagram', imageSourceId: generatedId });
    const imageArtifact = await withTenant(tenant, (db) =>
      db.harnessArtifact.findFirstOrThrow({ where: { runId: f.taskId, kind: 'generate_image' } }),
    );
    expect(imageArtifact.referenceId).toBe(generatedId);
    const before = requests.length;
    await f.processor(f.job);
    expect(requests.length).toBe(before);
  } finally {
    if (generatedId) {
      const { deleteLearningFile } = await import('@void-space/db');
      const source = await withTenant(tenant, (db) =>
        db.learningSource.findUnique({ where: { id: generatedId! } }),
      );
      if (source?.storagePath)
        await deleteLearningFile(source.storagePath, process.env.STAGING_DIR ?? '.staging');
      await withTenant(tenant, (db) =>
        db.learningSource.deleteMany({ where: { id: generatedId! } }),
      );
    }
    vi.unstubAllEnvs();
  }
});
it('keeps a requested lesson creation step when the planner asks clarification questions', async () => {
  const { ensureHarnessRun } = await import('@void-space/db');
  const f = await fixture();
  await withTenant(tenant, (db) => ensureHarnessRun(db, tenant, owner, f.taskId, 'bullmq'));
  responses.push({
    message: 'Which outcome should the lesson prioritize?',
    action: 'respond',
    topic: 'Electricity',
    questions: ['Which learning outcome matters most?'],
  });
  const result = await processLearningAgent(
    tenant,
    f.taskId,
    owner,
    {
      ...f.input,
      context: {
        ...f.input.context,
        message: 'Plan a lesson about electricity',
        mode: 'plan',
        visualPreference: 'ask',
      },
    },
    config(),
  );
  expect(result.modelSelectionRequired).toBe(true);
  expect(result.proposedSteps).toEqual(
    expect.arrayContaining([expect.objectContaining({ action: 'create_lesson' })]),
  );
  expect(result.planId).toBeUndefined();
});
it('Act mode executes a clear lesson request instead of asking routine permission', async () => {
  const { ensureHarnessRun } = await import('@void-space/db');
  const f = await fixture();
  await withTenant(tenant, (db) => ensureHarnessRun(db, tenant, owner, f.taskId, 'bullmq'));
  responses.push(
    { message: 'Should I start the lesson?', action: 'respond', topic: 'Electricity' },
    lessonTemplate({
      topic: 'Electricity',
      audience: 'Learners aged 13+',
      durationMinutes: 30,
      instructions: '',
      sourceIds: [],
    }),
  );
  const result = await processLearningAgent(
    tenant,
    f.taskId,
    owner,
    {
      ...f.input,
      context: { ...f.input.context, mode: 'act', visualPreference: 'none', illustrations: 'off' },
    },
    config(),
  );
  planIds.push(result.planId as string);
  expect(result.planId).toBeTruthy();
  expect(result.planning).not.toBe(true);
});
