import { createHash, randomUUID } from 'node:crypto';
import {
  ROLE_PERMISSIONS,
  modelAllowsAi,
  lessonPlanSchema,
  canonicalHarnessValue,
  HARNESS_LIMITS,
  providerPolicySchema,
  type ProviderPolicy,
  type HarnessManifest,
} from '@void-space/types';
import type { Prisma } from '../generated/client';
import { prisma } from './client';
import { withTenant, type TenantClient } from './tenant';
export const harnessV2Enabled = () => process.env.LEARNING_HARNESS_VERSION === '2';
export const harnessHash = (v: unknown) =>
  createHash('sha256').update(canonicalHarnessValue(v)).digest('hex');
const json = (v: unknown) => v as Prisma.InputJsonValue;
export class HarnessPause extends Error {
  constructor(
    readonly status = 'awaiting_approval',
    message = 'Generation approval required',
  ) {
    super(message);
    this.name = 'HarnessPause';
  }
}
export class HarnessConflict extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HarnessConflict';
  }
}
export function environmentProviderPolicy(): ProviderPolicy {
  return providerPolicySchema.parse({
    textBaseUrl:
      process.env.AI_TEXT_BASE_URL || process.env.AI_BASE_URL || 'http://127.0.0.1:11434/v1',
    textModel: process.env.AI_TEXT_MODEL || 'unconfigured',
    textSecretRef: 'AI_TEXT_API_KEY',
    visionBaseUrl: process.env.AI_VISION_BASE_URL || undefined,
    visionModel: process.env.AI_VISION_MODEL || undefined,
    visionSecretRef: 'AI_VISION_API_KEY',
    imageUrl: process.env.AI_IMAGE_BASE_URL || undefined,
    imageModel: process.env.AI_IMAGE_MODEL || undefined,
    imageSecretRef: 'AI_IMAGE_API_KEY',
    reasoningAllowance: Number(process.env.AI_TEXT_REASONING_TOKEN_ALLOWANCE || 0),
    cloudFallback: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_MODEL),
    imageSize: process.env.AI_IMAGE_SIZE || '1024x1024',
  });
}
export async function harnessConfiguration(ownerId: string, stable = false) {
  const rows = await prisma.$queryRaw<
    { id: string; kind: string; status: string; payload: unknown }[]
  >`SELECT * FROM harness_configuration()`;
  const provider = rows.find((r) => r.kind === 'provider' && r.status === 'active');
  const policy = providerPolicySchema.parse(provider?.payload ?? environmentProviderPolicy());
  const canary = rows.find((r) => r.kind === 'release' && r.status === 'canary');
  const useCanary =
    !stable && canary && parseInt(harnessHash(ownerId + canary.id).slice(0, 8), 16) % 100 < 10;
  const release = useCanary
    ? canary
    : rows.find((r) => r.kind === 'release' && r.status === 'active');
  const guidance =
    release?.payload && typeof release.payload === 'object' && 'guidance' in release.payload
      ? String(release.payload.guidance)
      : '';
  const providerVersion = harnessHash({
    policy,
    fallback: {
      base: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
      text: process.env.OPENROUTER_MODEL,
      vision: process.env.OPENROUTER_VISION_MODEL,
      freeOnly: process.env.OPENROUTER_FREE_ONLY,
      disableReasoning: process.env.OPENROUTER_DISABLE_REASONING,
    },
  });
  return {
    policy,
    guidance,
    releaseId: release?.id ?? null,
    providerVersion,
    version: harnessHash({ providerVersion, releaseId: release?.id ?? null }),
  };
}
async function bindHarnessPrompt(
  db: TenantClient,
  run: { id: string; state: unknown },
  current: Awaited<ReturnType<typeof harnessConfiguration>>,
) {
  const state = run.state as Record<string, unknown>;
  let prompt = state.promptRelease as { releaseId: string | null; guidance: string } | undefined;
  if (!prompt) {
    prompt = { releaseId: current.releaseId, guidance: current.guidance };
    await db.learningAgentRun.update({
      where: { id: run.id },
      data: { state: json({ ...state, promptRelease: prompt }) },
    });
  }
  return {
    ...current,
    ...prompt,
    version: harnessHash({ providerVersion: current.providerVersion, releaseId: prompt.releaseId }),
  };
}
export async function harnessRunConfiguration(tenantId: string, ownerId: string, runId: string) {
  const current = await harnessConfiguration(ownerId);
  return withTenant(tenantId, async (db) => {
    await db.$queryRaw`SELECT id FROM learning_agent_runs WHERE id=${runId}::uuid FOR UPDATE`;
    const run = await db.learningAgentRun.findFirstOrThrow({ where: { id: runId, ownerId } });
    return bindHarnessPrompt(db, run, current);
  });
}
export async function ensureHarnessRun(
  db: TenantClient,
  tenantId: string,
  ownerId: string,
  runId: string,
  engine: string,
  state: unknown = {},
) {
  return db.learningAgentRun.upsert({
    where: { id: runId },
    create: {
      id: runId,
      tenantId,
      ownerId,
      engine,
      workflowVersion: 2,
      planVersion: 1,
      state: json(state),
    },
    update: {},
  });
}
function sourceIds(input: unknown): Set<string> {
  const ids = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) {
      v.forEach(walk);
      return;
    }
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (k === 'sourceIds' && Array.isArray(x))
        x.forEach((id) => typeof id === 'string' && ids.add(id));
      if (k === 'privateModelId' && typeof x === 'string') ids.add(x);
      if (k === 'model' && x && typeof x === 'object' && 'id' in x && typeof x.id === 'string')
        ids.add(x.id);
      walk(x);
    }
  };
  walk(input);
  return ids;
}
async function requireHarnessActor(db: TenantClient, ownerId: string, kind: string) {
  const actor = await db.user.findFirst({
    where: { id: ownerId, status: 'active' },
    include: { roles: { include: { role: true } } },
  });
  if (!actor) throw new HarnessConflict('The account is no longer active.');
  const permissions = actor.roles.flatMap((grant) => ROLE_PERMISSIONS[grant.role.name]);
  const allowed =
    kind === 'asset_enrich'
      ? permissions.includes('asset:upload-own')
      : permissions.includes('learning:manage') ||
        permissions.includes('learning:generate-private');
  if (!allowed) throw new HarnessConflict('Your current role no longer permits this generation.');
}
export async function harnessManifest(
  db: TenantClient,
  ownerId: string,
  kind: string,
  intent: unknown,
  config: Awaited<ReturnType<typeof harnessConfiguration>>,
): Promise<HarnessManifest> {
  await requireHarnessActor(db, ownerId, kind);
  const ids = [...sourceIds(intent)];
  const sources = ids.length
    ? await db.learningSource.findMany({
        where: { id: { in: ids }, ownerId, status: 'ready' },
        select: {
          id: true,
          title: true,
          metadata: true,
          mime: true,
          passages: true,
          storagePath: true,
        },
      })
    : [];
  if (sources.length !== ids.length)
    throw new HarnessConflict('A selected source is unavailable or no longer belongs to you.');
  if (sources.some((s) => s.mime === 'model/gltf-binary' && !modelAllowsAi(s.metadata)))
    throw new HarnessConflict('This model no longer permits AI processing.');
  const refs = sources.map((s) => ({
    id: s.id,
    title: s.title,
    version: harnessHash({ metadata: s.metadata, passages: s.passages, path: s.storagePath }),
  }));
  const object = intent as {
    input?: { context?: { plan?: { id?: string } }; planId?: string };
    context?: { plan?: { id?: string } };
    planId?: string;
  };
  const planId =
    object?.input?.context?.plan?.id ??
    object?.context?.plan?.id ??
    object?.input?.planId ??
    object?.planId;
  if (planId) {
    const plan = await db.lessonPlan.findFirst({ where: { id: planId, ownerId } });
    if (!plan) throw new HarnessConflict('The selected lesson is unavailable.');
    refs.push({
      id: plan.id,
      title: plan.title,
      version: harnessHash({ revision: plan.revision, definition: plan.definition }),
    });
  }
  const assets: { id: string; versionId?: string }[] = [];
  const collectAssets = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach(collectAssets);
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (
        key === 'asset' &&
        child &&
        typeof child === 'object' &&
        'id' in child &&
        typeof child.id === 'string'
      )
        assets.push(child as { id: string; versionId?: string });
      collectAssets(child);
    }
  };
  collectAssets(intent);
  for (const selected of new Map(assets.map((a) => [a.id, a])).values()) {
    let asset = await db.asset.findFirst({
      where: { id: selected.id, status: { in: ['approved', 'published'] } },
      include: { currentVersion: true },
    });
    if (!asset) {
      const grant = await db.entitlement.findFirst({
        where: { userId: ownerId, assetId: selected.id, revokedAt: null },
      });
      if (grant)
        asset = await withTenant(grant.sellerTenantId, (other) =>
          other.asset.findFirst({
            where: { id: selected.id, status: 'published' },
            include: { currentVersion: true },
          }),
        );
    }
    if (!asset?.currentVersion || selected.versionId !== asset.currentVersion.id)
      throw new HarnessConflict(
        'Model access or the selected version changed. Select the model again.',
      );
    refs.push({
      id: asset.id,
      title: asset.name,
      version: harnessHash({
        version: asset.currentVersion.id,
        mesh: asset.currentVersion.meshMetadata,
        description: asset.description,
        status: asset.status,
      }),
    });
  }
  if (kind === 'asset_enrich') {
    const versionId = (intent as { versionId?: string }).versionId;
    const version = await db.assetVersion.findFirst({
      where: { id: versionId, asset: { creatorId: ownerId } },
      include: { asset: true },
    });
    if (!version)
      throw new HarnessConflict('The asset version is no longer available to its owner.');
    refs.push({
      id: version.id,
      title: version.asset.name,
      version: harnessHash({
        id: version.id,
        mesh: version.meshMetadata,
        name: version.asset.name,
        tags: version.asset.tags,
      }),
    });
  }
  const policy = config.policy;
  const image = kind === 'generate_image' || kind === 'image_generate';
  const purpose = image
    ? 'image'
    : kind === 'label_model' || kind === 'plan_annotate'
      ? 'vision'
      : 'text';
  const url =
    purpose === 'image'
      ? policy.imageUrl
      : purpose === 'vision'
        ? policy.visionBaseUrl || policy.textBaseUrl
        : policy.textBaseUrl;
  const model =
    purpose === 'image'
      ? policy.imageModel
      : purpose === 'vision'
        ? policy.visionModel || policy.textModel
        : policy.textModel;
  const providers = [
    { purpose, model: model || 'unconfigured', origin: url ? new URL(url).origin : 'unconfigured' },
  ];
  if (purpose === 'vision')
    providers.push({
      purpose: 'text recovery',
      model: policy.textModel,
      origin: new URL(policy.textBaseUrl).origin,
    });
  if (!image && policy.cloudFallback && process.env.OPENROUTER_API_KEY) {
    const fallback =
      purpose === 'vision' ? process.env.OPENROUTER_VISION_MODEL : process.env.OPENROUTER_MODEL;
    if (fallback)
      providers.push({
        purpose: 'fallback',
        model: fallback,
        origin: new URL(process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').origin,
      });
  }
  if (
    purpose === 'vision' &&
    policy.cloudFallback &&
    process.env.OPENROUTER_API_KEY &&
    process.env.OPENROUTER_MODEL &&
    process.env.OPENROUTER_MODEL !== process.env.OPENROUTER_VISION_MODEL
  )
    providers.push({
      purpose: 'text recovery fallback',
      model: process.env.OPENROUTER_MODEL,
      origin: new URL(process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').origin,
    });
  const raw = intent as {
    summary?: string;
    prompt?: string;
    question?: string;
    request?: { topic?: string };
    input?: { context?: { message?: string } };
  };
  const summary =
    raw?.summary ??
    raw?.prompt ??
    raw?.question ??
    raw?.request?.topic ??
    raw?.input?.context?.message ??
    kind.replaceAll('_', ' ');
  return {
    action: kind,
    summary: summary.slice(0, 3000),
    sources: refs,
    configurationVersion: config.version,
    providers,
    cloudFallback: !image && policy.cloudFallback,
    budget: {
      maxAttempts: image ? 1 : 4,
      maxTokens: image ? 0 : ['create_lesson', 'revise_lesson'].includes(kind) ? 32000 : 16000,
      maxActiveMs:
        image || ['create_lesson', 'revise_lesson'].includes(kind)
          ? 180000
          : purpose === 'vision'
            ? 120000
            : 90000,
      images: image ? 1 : 0,
    },
  };
}
export async function prepareHarnessStep(
  tenantId: string,
  ownerId: string,
  runId: string,
  key: string,
  kind: string,
  intent: unknown,
  dependsOn: string[] = [],
  context?: { db: TenantClient; configuration: Awaited<ReturnType<typeof harnessConfiguration>> },
) {
  const config = context?.configuration ?? (await harnessConfiguration(ownerId));
  const prepare = async (db: TenantClient) => {
    await db.$queryRaw`SELECT id FROM learning_agent_runs WHERE id=${runId}::uuid FOR UPDATE`;
    const run = await db.learningAgentRun.findFirst({
      where: { id: runId, ownerId, workflowVersion: 2 },
    });
    if (!run) throw new HarnessConflict('Agent run is unavailable.');
    const bound = await bindHarnessPrompt(db, run, config);
    const task = await db.learningTask.findFirst({ where: { id: runId, ownerId } });
    if (!task || ['cancelled', 'expired'].includes(task.status))
      throw new HarnessConflict('This run is no longer active.');
    const previous = await db.harnessStep.findUnique({ where: { runId_key: { runId, key } } });
    if (previous?.status === 'succeeded') return previous;
    if (
      previous &&
      previous.leaseUntil &&
      previous.leaseUntil > new Date() &&
      previous.status === 'running'
    )
      throw new HarnessPause('queued');
    if (previous && previous.expiresAt <= new Date() && previous.status === 'awaiting_approval') {
      await db.harnessStep.update({ where: { id: previous.id }, data: { status: 'expired' } });
      await db.learningTask.update({ where: { id: runId }, data: { status: 'expired' } });
      return db.harnessStep.findUniqueOrThrow({ where: { id: previous.id } });
    }
    if (!previous && (await db.harnessStep.count({ where: { runId } })) >= HARNESS_LIMITS.steps)
      throw new HarnessConflict('The run reached its six-step content budget.');
    const manifest = await harnessManifest(db, ownerId, kind, intent, bound),
      hash = harnessHash({ manifest, intent });
    if (previous && previous.manifestHash === hash) return previous;
    const step = previous
      ? await db.harnessStep.update({
          where: { id: previous.id },
          data: {
            revision: { increment: 1 },
            status: 'awaiting_approval',
            approvedAt: null,
            intent: json(intent),
            manifest: json(manifest),
            manifestHash: hash,
            expiresAt: new Date(Date.now() + HARNESS_LIMITS.approvalMs),
            error: null,
            leaseUntil: null,
            leaseToken: null,
          },
        })
      : await db.harnessStep.create({
          data: {
            tenantId,
            ownerId,
            runId,
            key,
            kind,
            intent: json(intent),
            manifest: json(manifest),
            manifestHash: hash,
            dependsOn: json(dependsOn),
            expiresAt: new Date(Date.now() + HARNESS_LIMITS.approvalMs),
          },
        });
    await db.learningTask.update({
      where: { id: runId },
      data: { status: 'awaiting_approval', error: null },
    });
    await db.learningAgentEvent.create({
      data: { tenantId, runId, payload: { type: 'approval_required', stepId: step.id } },
    });
    return step;
  };
  return context ? prepare(context.db) : withTenant(tenantId, prepare);
}
export async function recordHarnessDecision(
  tenantId: string,
  ownerId: string,
  runId: string,
  stepId: string,
  input: {
    revision: number;
    manifestHash: string;
    decision: 'approve' | 'reject';
    requestKey: string;
  },
  authorization: 'owner' | 'act' = 'owner',
) {
  const currentConfig = await harnessConfiguration(ownerId);
  return withTenant(tenantId, async (db) => {
    await db.$queryRaw`SELECT id FROM learning_agent_runs WHERE id=${runId}::uuid FOR UPDATE`;
    const run = await db.learningAgentRun.findFirst({ where: { id: runId, ownerId } });
    if (!run) throw new HarnessConflict('Approval step not found.');
    const bound = await bindHarnessPrompt(db, run, currentConfig);
    const step = await db.harnessStep.findFirst({ where: { id: stepId, runId, ownerId } });
    if (!step) throw new HarnessConflict('Approval step not found.');
    const duplicate = await db.harnessApproval.findUnique({
      where: { ownerId_requestKey: { ownerId, requestKey: input.requestKey } },
    });
    if (duplicate) {
      if (
        duplicate.stepId !== stepId ||
        duplicate.revision !== input.revision ||
        duplicate.decision !== input.decision
      )
        throw new HarnessConflict('An approval key cannot be reused.');
      return { status: step.status, duplicate: true };
    }
    const task = await db.learningTask.findFirst({ where: { id: runId, ownerId } });
    if (!task || ['cancelled', 'completed', 'expired'].includes(task.status))
      throw new HarnessConflict('This run is no longer active.');
    if (
      authorization === 'act' &&
      (task.kind !== 'agent_turn' ||
        (task.input as { context?: { mode?: string } }).context?.mode !== 'act')
    )
      throw new HarnessConflict('This run did not authorize Act mode.');
    if (
      step.revision !== input.revision ||
      step.manifestHash !== input.manifestHash ||
      !['awaiting_approval'].includes(step.status)
    )
      throw new HarnessConflict('This approval changed. Reload its preview.');
    if (step.expiresAt <= new Date())
      throw new HarnessConflict(
        'This approval expired. Start a new run from your saved artifacts.',
      );
    const manifest = await harnessManifest(db, ownerId, step.kind, step.intent, bound);
    if (harnessHash({ manifest, intent: step.intent }) !== step.manifestHash)
      throw new HarnessConflict(
        'Source or provider policy changed. Refresh this approval before continuing.',
      );
    await db.harnessApproval.create({
      data: {
        tenantId,
        ownerId,
        runId,
        stepId,
        revision: step.revision,
        manifestHash: step.manifestHash,
        decision: input.decision,
        requestKey: input.requestKey,
      },
    });
    if (input.decision === 'reject') {
      await db.harnessStep.updateMany({
        where: { runId, status: { in: ['awaiting_approval', 'approved', 'queued'] } },
        data: { status: 'cancelled' },
      });
      await db.harnessStep.update({ where: { id: stepId }, data: { status: 'rejected' } });
      await db.learningTask.update({ where: { id: runId }, data: { status: 'cancelled' } });
      await db.learningAgentRun.update({ where: { id: runId }, data: { cancelledAt: new Date() } });
    } else {
      await db.harnessStep.update({
        where: { id: stepId },
        data: { status: 'approved', approvedAt: new Date(), error: null },
      });
      await db.learningTask.update({
        where: { id: runId },
        data: { status: 'queued', error: null },
      });
      if (authorization === 'owner')
        await db.harnessOutbox.upsert({
          where: { operationKey: `${step.id}-${step.revision}` },
          create: {
            tenantId,
            ownerId,
            runId,
            operationKey: `${step.id}-${step.revision}`,
            queue: step.kind === 'asset_enrich' ? 'ai-enrichment' : 'learning',
          },
          update: {},
        });
    }
    await db.learningAgentEvent.create({
      data: {
        tenantId,
        runId,
        payload: { type: 'approval_decision', stepId, decision: input.decision, authorization },
      },
    });
    return { status: input.decision === 'approve' ? 'queued' : 'cancelled', duplicate: false };
  });
}
export async function claimHarnessStep(tenantId: string, ownerId: string, stepId: string) {
  const config = await harnessConfiguration(ownerId);
  return withTenant(tenantId, async (db) => {
    await db.$queryRaw`SELECT id FROM harness_steps WHERE id=${stepId}::uuid FOR UPDATE`;
    const step = await db.harnessStep.findFirstOrThrow({ where: { id: stepId, ownerId } });
    if (step.status === 'succeeded') return { step, cached: true };
    if (step.status !== 'approved')
      throw new HarnessPause(step.status === 'running' ? 'queued' : 'awaiting_approval');
    if (step.expiresAt <= new Date()) throw new HarnessConflict('This approval expired.');
    const run = await db.learningAgentRun.findFirstOrThrow({ where: { id: step.runId, ownerId } });
    const bound = await bindHarnessPrompt(db, run, config);
    const manifest = await harnessManifest(db, ownerId, step.kind, step.intent, bound);
    if (harnessHash({ manifest, intent: step.intent }) !== step.manifestHash)
      throw new HarnessConflict(
        'Sources or provider policy changed after approval. Refresh the approval.',
      );
    const task = await db.learningTask.findFirst({ where: { id: step.runId, ownerId } });
    if (!task || ['cancelled', 'expired'].includes(task.status))
      throw new HarnessConflict('This run was stopped.');
    const dependencies = Array.isArray(step.dependsOn)
      ? step.dependsOn.filter((x): x is string => typeof x === 'string')
      : [];
    if (
      dependencies.length &&
      (await db.harnessStep.count({
        where: { runId: step.runId, key: { in: dependencies }, status: 'succeeded' },
      })) !== dependencies.length
    )
      throw new HarnessPause('queued');
    await db.learningTask.update({ where: { id: step.runId }, data: { status: 'active' } });
    const leaseToken = randomUUID();
    return {
      step: await db.harnessStep.update({
        where: { id: step.id },
        data: {
          status: 'running',
          leaseUntil: new Date(Date.now() + 60000),
          leaseToken,
          attempts: { increment: 1 },
        },
      }),
      cached: false,
    };
  });
}
export async function completeHarnessStep(
  tenantId: string,
  ownerId: string,
  stepId: string,
  leaseToken: string,
  result: unknown,
  kind: string,
) {
  const config = await harnessConfiguration(ownerId);
  return withTenant(tenantId, async (db) => {
    await db.$queryRaw`SELECT id FROM harness_steps WHERE id=${stepId}::uuid FOR UPDATE`;
    const step = await db.harnessStep.findFirstOrThrow({ where: { id: stepId, ownerId } });
    if (step.status === 'succeeded') return step.result;
    const task = await db.learningTask.findFirst({ where: { id: step.runId, ownerId } });
    if (step.leaseToken !== leaseToken || task?.status === 'cancelled')
      throw new HarnessConflict('Execution was cancelled or superseded.');
    const latestManifest = await harnessManifest(db, ownerId, step.kind, step.intent, config);
    if (
      harnessHash(latestManifest.sources) !==
      harnessHash((step.manifest as unknown as HarnessManifest).sources)
    )
      throw new HarnessConflict(
        'A selected source changed during generation. Review the saved inputs before retrying.',
      );
    const value = result as {
      planId?: string;
      sourceId?: string;
      modelId?: string;
      definition?: unknown;
      proposal?: boolean;
    };
    if (
      ['create_lesson', 'plan_generate'].includes(kind) &&
      value.definition &&
      !value.proposal &&
      !value.planId
    ) {
      const definition = lessonPlanSchema.parse(value.definition);
      const plan = await db.lessonPlan.create({
        data: {
          id: step.id,
          tenantId,
          ownerId,
          title: definition.title,
          definition: json(definition),
        },
      });
      value.planId = plan.id;
    }
    await db.harnessArtifact.upsert({
      where: { stepId },
      create: {
        tenantId,
        ownerId,
        runId: step.runId,
        stepId,
        kind,
        referenceId: ['generate_image', 'image_generate'].includes(kind)
          ? (value?.sourceId ?? null)
          : (value?.planId ?? value?.sourceId ?? value?.modelId ?? null),
        result: json(result),
        fingerprint: harnessHash(result),
      },
      update: {},
    });
    await db.harnessStep.update({
      where: { id: stepId },
      data: {
        status: 'succeeded',
        result: json(result),
        leaseUntil: null,
        leaseToken: null,
        error: null,
      },
    });
    return result;
  });
}
export async function failHarnessStep(
  tenantId: string,
  ownerId: string,
  stepId: string,
  leaseToken: string,
  message: string,
  uncertain = false,
) {
  await withTenant(tenantId, (db) =>
    db.harnessStep.updateMany({
      where: { id: stepId, ownerId, leaseToken, status: 'running' },
      data: {
        status: 'failed',
        error: uncertain
          ? `The image request may have completed remotely. Review before approving a retry. ${/^(The image service|Generated image|This step|Image generation)/.test(message) ? message.slice(0, 600) : 'Check the image provider and your saved lesson.'}`
          : message.slice(0, 1000),
        leaseUntil: null,
        leaseToken: null,
      },
    }),
  );
}
export async function reserveHarnessAttempt(
  tenantId: string,
  ownerId: string,
  runId: string,
  stepId: string | null,
  provider: string,
  model: string,
  tokens: number,
  timeoutMs: number,
) {
  return withTenant(tenantId, async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('void-harness-capacity'))`;
    const task = await db.learningTask.findFirst({ where: { id: runId, ownerId } });
    if (!task || ['cancelled', 'expired', 'failed'].includes(task.status))
      throw new HarnessConflict('This run was stopped.');
    if (!['harness_evaluation', 'harness_proposal'].includes(task.kind))
      await requireHarnessActor(db, ownerId, task.kind);
    const run = await db.learningAgentRun.findFirstOrThrow({ where: { id: runId, ownerId } });
    const state = run.state as {
      evaluationBudget?: { attempts: number; tokens: number; activeMs: number };
    };
    const limits = state.evaluationBudget ?? {
      attempts: HARNESS_LIMITS.attempts,
      tokens: HARNESS_LIMITS.tokens,
      activeMs: HARNESS_LIMITS.activeMs,
    };
    const usage = await db.harnessUsage.findMany({ where: { runId } });
    const elapsed = (rows: typeof usage) =>
      rows.reduce(
        (n, u) =>
          n +
          (u.status === 'reserved'
            ? Math.min(
                Date.now() - u.createdAt.getTime(),
                u.expiresAt.getTime() - u.createdAt.getTime(),
              )
            : u.elapsedMs),
        0,
      );
    // A repair receives the remaining approved time, never a new full budget.
    let approvedTimeoutMs = Math.min(timeoutMs, limits.activeMs - elapsed(usage));
    if (
      usage.length >= limits.attempts ||
      usage.reduce(
        (n, u) => n + (u.status === 'succeeded' ? u.outputTokens : u.reservedTokens),
        0,
      ) +
        tokens >
        limits.tokens ||
      approvedTimeoutMs < 1000
    )
      throw new HarnessConflict('This run reached its approved execution budget.');
    if (stepId) {
      const step = await db.harnessStep.findFirst({
        where: { id: stepId, runId, ownerId, status: 'running' },
      });
      if (!step) throw new HarnessConflict('The approved step is no longer running.');
      const budget = (step.manifest as unknown as HarnessManifest).budget;
      const used = usage.filter(
        (u) => u.stepId === stepId && (!step.approvedAt || u.createdAt >= step.approvedAt),
      );
      approvedTimeoutMs = Math.min(approvedTimeoutMs, budget.maxActiveMs - elapsed(used));
      if (
        used.length >= budget.maxAttempts ||
        used.reduce(
          (n, u) => n + (u.status === 'succeeded' ? u.outputTokens : u.reservedTokens),
          0,
        ) +
          tokens >
          budget.maxTokens ||
        approvedTimeoutMs < 1000
      )
        throw new HarnessConflict('This step reached its approved execution budget.');
    }
    const channel = provider === 'image' ? 'image' : 'text';
    const [capacity] = await db.$queryRaw<
      { count: bigint }[]
    >`SELECT harness_capacity(${channel}) AS count`;
    if (Number(capacity?.count ?? 0) >= (channel === 'image' ? 1 : 4))
      throw new HarnessPause('queued');
    if (
      await db.harnessUsage.count({
        where: { ownerId, status: 'reserved', expiresAt: { gt: new Date() } },
      })
    )
      throw new HarnessPause('queued');
    const reservation = await db.harnessUsage.create({
      data: {
        tenantId,
        ownerId,
        runId,
        stepId,
        provider,
        model,
        reservedTokens: tokens,
        expiresAt: new Date(Date.now() + approvedTimeoutMs + 5000),
      },
    });
    return { ...reservation, timeoutMs: approvedTimeoutMs };
  });
}

/** Explicit retries create a new immutable approval revision, never reuse a consumed decision. */
export async function refreshHarnessStep(
  tenantId: string,
  ownerId: string,
  runId: string,
  stepId: string,
) {
  const config = await harnessConfiguration(ownerId);
  return withTenant(tenantId, async (db) => {
    await db.$queryRaw`SELECT id FROM learning_agent_runs WHERE id=${runId}::uuid FOR UPDATE`;
    const run = await db.learningAgentRun.findFirstOrThrow({ where: { id: runId, ownerId } });
    const bound = await bindHarnessPrompt(db, run, config);
    const step = await db.harnessStep.findFirstOrThrow({ where: { id: stepId, runId, ownerId } });
    const task = await db.learningTask.findFirstOrThrow({ where: { id: runId, ownerId } });
    if (
      ['completed', 'cancelled', 'expired'].includes(task.status) ||
      !['awaiting_approval', 'failed', 'approved'].includes(step.status)
    )
      throw new HarnessConflict('This step cannot be refreshed.');
    const manifest = await harnessManifest(db, ownerId, step.kind, step.intent, bound);
    const updated = await db.harnessStep.update({
      where: { id: stepId },
      data: {
        revision: { increment: 1 },
        manifest: json(manifest),
        manifestHash: harnessHash({ manifest, intent: step.intent }),
        approvedAt: null,
        status: 'awaiting_approval',
        error: null,
        leaseToken: null,
        leaseUntil: null,
        expiresAt: new Date(Date.now() + HARNESS_LIMITS.approvalMs),
      },
    });
    await db.learningTask.update({
      where: { id: runId },
      data: { status: 'awaiting_approval', error: null },
    });
    await db.learningAgentEvent.create({
      data: {
        tenantId,
        runId,
        payload: { type: 'approval_refreshed', stepId, revision: updated.revision },
      },
    });
    return updated;
  });
}
export async function finishHarnessAttempt(
  tenantId: string,
  ownerId: string,
  id: string,
  outcome: {
    status: 'succeeded' | 'failed';
    inputTokens: number;
    outputTokens: number;
    elapsedMs: number;
  },
) {
  await withTenant(tenantId, (db) =>
    db.harnessUsage.updateMany({
      where: { id, ownerId, status: 'reserved' },
      data: { ...outcome, expiresAt: new Date() },
    }),
  );
}

/** Revocation removes copied examples and invalidates all releases evaluated with them. */
export async function revokeHarnessFeedbackConsent(
  tenantId: string,
  ownerId: string,
  feedbackId: string,
) {
  await withTenant(tenantId, async (db) => {
    const updated = await db.harnessFeedback.updateMany({
      where: { id: feedbackId, ownerId },
      data: { consent: false, revokedAt: new Date() },
    });
    if (!updated.count) throw new HarnessConflict('Feedback not found.');
  });
  const { withPlatform } = await import('./tenant');
  await withPlatform((db) =>
    db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('harness-governance'))`;
      const datasets = await tx.harnessGovernance.findMany({ where: { kind: 'dataset' } });
      for (const dataset of datasets) {
        const payload = dataset.payload as { title?: string; cases?: { feedbackId?: string }[] };
        if (!payload.cases?.some((c) => c.feedbackId === feedbackId)) continue;
        await tx.harnessGovernance.update({
          where: { id: dataset.id },
          data: {
            status: 'revoked',
            payload: json({
              ...payload,
              cases: payload.cases.filter((c) => c.feedbackId !== feedbackId),
            }),
          },
        });
        const evaluations = await tx.harnessGovernance.findMany({
          where: { kind: 'evaluation', payload: { path: ['datasetId'], equals: dataset.id } },
        });
        await tx.harnessGovernance.updateMany({
          where: { id: { in: evaluations.map((e) => e.id) } },
          data: { status: 'revoked' },
        });
        await tx.harnessGovernance.updateMany({
          where: { kind: 'release', parentId: { in: evaluations.map((e) => e.id) } },
          data: { status: 'revoked' },
        });
      }
      await tx.platformEvent.create({
        data: { actorId: ownerId, action: 'harness.consent_revoked', targetId: feedbackId },
      });
    }),
  );
}
