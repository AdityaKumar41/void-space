/**
 * Local TDD03 spike. Run the API and worker modes in separate processes with
 * separate STAGING_DIR values. The "local" modes exercise the current handoff.
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const mode = process.argv[2];
const api = mode === 'api-local' || mode === 'api-object';
const worker = mode === 'worker-local' || mode === 'worker-object';
const root = process.env.STAGING_DIR ?? '';
const queue = 'asset-store';

function fixtureUrl(name: string, pathname: string) {
  const url = new URL(process.env[name] ?? '');
  if (url.hostname !== '127.0.0.1' || url.pathname !== pathname)
    throw new Error(`${name} must point to the isolated local TDD fixture`);
}

if ((!api && !worker) || !isAbsolute(root) || process.env.S3_BUCKET !== 'void-tdd-private')
  throw new Error('Supply a TDD fixture, an absolute staging path and an API or worker mode.');
fixtureUrl('DATABASE_URL', '/tdd');
fixtureUrl('PLATFORM_DATABASE_URL', '/tdd');
fixtureUrl('REDIS_URL', '/1');
fixtureUrl('S3_ENDPOINT', '/');

const { disconnectAll, withTenant } = await import('../../packages/db/src/index');
const { assetStore } = await import('../../packages/storage/src/index');

async function hashFile(path: string) {
  const digest = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) {
    size += chunk.length;
    digest.update(chunk);
  }
  return { size, sha256: digest.digest('hex') };
}

function stagingKey(tenantId: string, versionId: string) {
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  if (!uuid.test(tenantId) || !uuid.test(versionId)) throw new Error('Invalid fixture identifiers');
  return `tdd03-stage/${tenantId}/${versionId}`;
}

if (api) {
  const { buildApp, preflight } = await import('../../apps/api/src/app');
  const { loadEnv } = await import('../../apps/api/src/env');
  const { JobProducer } = await import('../../apps/api/src/lib/jobs');
  const env = loadEnv();

  if (mode === 'api-object') {
    const enqueue = JobProducer.prototype.enqueue;
    JobProducer.prototype.enqueue = async function (record) {
      if (record.queue !== queue) return enqueue.call(this, record);
      const { stagingPath, ...payload } = record.payload;
      if (typeof stagingPath !== 'string') throw new Error('No staged fixture file');
      const key = stagingKey(record.tenantId, String(payload.versionId));
      const { size, sha256 } = await hashFile(stagingPath);
      await assetStore().putFile(key, stagingPath, size, sha256);
      console.log(JSON.stringify({ event: 'stage.put', key, size, sha256 }));
      return enqueue.call(this, {
        ...record,
        payload: { ...payload, objectStage: { key, size, sha256 } },
      });
    };
  }

  await preflight(env);
  const app = await buildApp(env);
  await app.listen({ host: '127.0.0.1', port: env.API_PORT });
  console.log(JSON.stringify({ event: 'api.ready', mode, pid: process.pid }));
  process.once('SIGTERM', async () => {
    await app.close();
    await disconnectAll();
    process.exit(0);
  });
}

if (worker) {
  const requireWorker = createRequire(new URL('../../apps/worker/package.json', import.meta.url));
  const { Worker } = requireWorker(
    'bullmq',
  ) as typeof import('../../apps/worker/node_modules/bullmq');
  const { default: IORedis } = requireWorker(
    'ioredis',
  ) as typeof import('../../apps/worker/node_modules/ioredis');
  const pino = requireWorker('pino') as typeof import('../../apps/worker/node_modules/pino');
  const { createAssetStoreProcessor } =
    await import('../../apps/worker/src/processors/asset-store');
  const processAssetStore = createAssetStoreProcessor({ logger: pino() });
  const connection = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });

  const consumer = new Worker(
    queue,
    async (job) => {
      if (mode === 'worker-local') return processAssetStore(job);
      const { tenantId, versionId, assetId, objectStage } = job.data;
      const key = stagingKey(tenantId, versionId);
      if (objectStage?.key !== key) throw new Error('Unexpected staged object reference');
      const version = await withTenant(tenantId, (db) =>
        db.assetVersion.findUniqueOrThrow({
          where: { id: versionId, assetId },
          select: { sizeBytes: true, pinStatus: true },
        }),
      );
      if (version.pinStatus === 'pinned') {
        const result = await processAssetStore(job);
        await assetStore().delete(key);
        return result;
      }
      const { size, sha256 } = objectStage;
      const head = await assetStore().head(key);
      if (head.sizeBytes !== size || BigInt(size) !== version.sizeBytes || head.sha256 !== sha256)
        throw new Error('Staged object metadata did not match the accepted upload');

      const directory = join(root, tenantId, versionId);
      await mkdir(directory, { recursive: true });
      const file = join(directory, 'upload');
      try {
        const object = await assetStore().get(key);
        await pipeline(object.body, createWriteStream(file));
        const actual = await hashFile(file);
        if (actual.size !== size || actual.sha256 !== sha256)
          throw new Error('Staged object bytes failed integrity verification');
        console.log(JSON.stringify({ event: 'stage.hydrated', key, size, sha256 }));
        await withTenant(tenantId, (db) =>
          db.assetVersion.update({
            where: { id: versionId, assetId },
            data: { stagingPath: file },
          }),
        );
        const result = await processAssetStore(job);
        await assetStore().delete(key);
        return result;
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
    {
      connection,
      lockDuration: 3_000,
      stalledInterval: 2_000,
    },
  );
  consumer.on('failed', (job, error) =>
    console.log(
      JSON.stringify({
        event: 'worker.failed',
        jobId: job?.id,
        message: error.message,
      }),
    ),
  );
  await consumer.waitUntilReady();
  console.log(JSON.stringify({ event: 'worker.ready', mode, pid: process.pid }));
  process.once('SIGTERM', async () => {
    await consumer.close();
    await connection.quit();
    await disconnectAll();
    process.exit(0);
  });
}
