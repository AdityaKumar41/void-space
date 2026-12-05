import { downloadPublicSource } from './sources/download';
import { generationScope } from '@void-space/ai/governance';
import { writeLearningFile, deleteLearningFile } from '@void-space/db';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { withTenant, learningStorageRoot } from '@void-space/db';
import { learningToolProgress } from './progress';

async function imageRequest(
  prompt: string,
  config: { url: string; model: string; key?: string; size?: string },
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 175000,
) {
  const url = new URL(config.url);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error('Invalid image provider configuration');
  const signal = AbortSignal.timeout(timeoutMs);
  const response = await fetchImpl(url, {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: {
      'content-type': 'application/json',
      ...(config.key ? { authorization: `Bearer ${config.key}` } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      prompt,
      size: config.size ?? '1024x1024',
      response_format: 'b64_json',
      n: 1,
    }),
  });
  if (!response.ok)
    throw Error(
      `The image service returned HTTP ${response.status}. Check the configured image model and endpoint, then try again.`,
    );
  const reader = response.body?.getReader();
  if (!reader) throw Error('The image service returned no image.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 16 * 1024 * 1024) throw Error('Generated image exceeds the 16 MB limit.');
      chunks.push(part.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  let bytes: Buffer = Buffer.concat(chunks);
  if (!response.headers.get('content-type')?.startsWith('image/')) {
    let body: any;
    try {
      body = JSON.parse(bytes.toString());
    } catch {
      throw Error('The image service returned an unsupported response.');
    }
    if (body.error)
      throw Error('The image service rejected the generation request. Check model access.');
    const image =
      body.data?.[0]?.b64_json ??
      body.images?.[0] ??
      body.image ??
      body.image_base64 ??
      body.data?.[0]?.url;
    if (typeof image !== 'string')
      throw Error('The image service returned no supported image data.');
    if (/^https?:/i.test(image)) {
      const remote = new URL(image);
      if (remote.protocol !== 'https:' || remote.origin !== url.origin)
        throw Error('The image service must use its approved origin, not a remote URL.');
      bytes = (await downloadPublicSource(remote.href, 0, [url.origin], signal)).bytes;
    } else {
      const encoded = image.replace(/^data:image\/(png|jpeg|webp);base64,/, '');
      if (!/^[a-zA-Z0-9+/=\s]+$/.test(encoded))
        throw Error('The image service returned invalid image data.');
      bytes = Buffer.from(encoded, 'base64');
    }
  }
  const raster =
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (bytes[0] === 255 && bytes[1] === 216) ||
    (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP');
  if (!raster) throw Error('The image service did not return a readable image.');
  try {
    return await sharp(bytes, { limitInputPixels: 16_000_000 })
      .rotate()
      .resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    throw Error('The image service did not return a readable image.');
  }
}
export async function fluxImage(
  prompt: string,
  config: { url: string; model: string; key?: string; size?: string },
  fetchImpl: typeof fetch = fetch,
) {
  const scope = generationScope();
  if (scope?.mode === 'planning')
    throw new Error('Image generation requires its own approved content step.');
  config = scope?.imageConfig ?? config;
  const grant = await scope?.reserve('image', config.model, 0, 180000),
    reservation = typeof grant === 'string' ? grant : grant?.id,
    started = Date.now();
  try {
    const bytes = await imageRequest(
      prompt,
      config,
      fetchImpl,
      typeof grant === 'object' ? Math.min(175000, grant.timeoutMs) : 175000,
    );
    if (reservation)
      await scope!.finish(reservation, {
        status: 'succeeded',
        inputTokens: 0,
        outputTokens: 0,
        elapsedMs: Date.now() - started,
      });
    return bytes;
  } catch (error) {
    if (reservation)
      await scope!.finish(reservation, {
        status: 'failed',
        inputTokens: 0,
        outputTokens: 0,
        elapsedMs: Date.now() - started,
      });
    throw error;
  }
}
export async function generateLearningImage(
  tenantId: string,
  taskId: string,
  ownerId: string,
  input: { prompt: string; title?: string },
  stagingDir = process.env.STAGING_DIR ?? '.staging',
) {
  if (process.env.AI_IMAGE_ENABLED === 'false')
    throw Error('Image generation is unavailable for now. Upload an approved image instead.');
  if (!process.env.AI_IMAGE_BASE_URL)
    throw Error('Image generation is not configured. Upload an approved image instead.');
  const operationId = generationScope()?.operationId;
  if (operationId) {
    const saved = await withTenant(tenantId, (db) =>
      db.learningSource.findFirst({
        where: { id: operationId, ownerId, mime: 'image/png', status: 'ready' },
      }),
    );
    if (saved) return { sourceId: saved.id, image: true, reviewed: false };
  }
  await learningToolProgress(tenantId, taskId, 'image', 'Creating an illustration', 'working');
  const bytes = await fluxImage(input.prompt, {
    url: process.env.AI_IMAGE_BASE_URL,
    model: process.env.AI_IMAGE_MODEL ?? 'flux',
    key: process.env.AI_IMAGE_API_KEY,
    size: process.env.AI_IMAGE_SIZE ?? '1024x1024',
  });
  const id = operationId ?? randomUUID(),
    directory = join(learningStorageRoot(stagingDir), tenantId);
  let path = join(directory, id);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  path = await writeLearningFile(path, bytes, stagingDir, 'image/png');
  try {
    await withTenant(tenantId, (db) =>
      db.learningSource.create({
        data: {
          id,
          tenantId,
          ownerId,
          title: (input.title ?? input.prompt).slice(0, 200),
          mime: 'image/png',
          status: 'ready',
          storagePath: path,
          passages: [],
          metadata: {
            generated: true,
            model:
              generationScope()?.imageConfig?.model ?? process.env.AI_IMAGE_MODEL ?? 'unconfigured',
            providerOrigin: new URL(
              generationScope()?.imageConfig?.url ?? process.env.AI_IMAGE_BASE_URL!,
            ).origin,
            generatedAt: new Date().toISOString(),
            runId: taskId,
            reviewed: false,
          },
        },
      }),
    );
  } catch (e) {
    await deleteLearningFile(path, stagingDir);
    throw e;
  }
  await learningToolProgress(
    tenantId,
    taskId,
    'image',
    'Creating an illustration',
    'complete',
    'Saved privately. Review before using it to teach.',
  );
  return { sourceId: id, image: true, reviewed: false };
}
