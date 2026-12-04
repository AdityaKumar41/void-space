/**
 * Job production (SRS §3.10, FR-11.x).
 *
 * The API is a BullMQ *producer*: it enqueues work and mirrors the job into Postgres
 * so the UI can poll progress without talking to Redis (FR-11.2). The worker owns
 * the lifecycle after that (`apps/worker/src/lib/job-tracking.ts`).
 *
 * Enqueueing is best-effort by design (NFR-REL.1): if Redis is unavailable the domain
 * change still commits — the asset exists, in `draft` with a failed job row — rather
 * than failing the whole request. The audit row and the failed job are what make that
 * visible instead of silent.
 */
import { Queue, type JobsOptions } from 'bullmq';
import IORedis, { type Redis } from 'ioredis';
import { QUEUE_POLICIES, type QueueName } from '@void-space/types';

export interface JobRecord {
  readonly id: string;
  readonly queue: QueueName;
  readonly tenantId: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: Record<string, unknown>;
  readonly maxAttempts: number;
}

export interface EnqueuedJob {
  readonly id: string;
  readonly queue: QueueName;
  readonly enqueued: boolean;
  readonly error?: string;
}

/** The BullMQ job options for a queue, from the shared §3.10 policy. */
export function jobOptionsFor(queue: QueueName): JobsOptions {
  const policy = QUEUE_POLICIES[queue];
  return {
    attempts: policy.attempts,
    backoff: { type: policy.backoff.type, delay: policy.backoff.delayMs },
    removeOnComplete: { age: 3_600, count: 500 },
    removeOnFail: false,
  };
}

export interface JobProducerOptions {
  readonly redisUrl: string;
  /** Injected for tests; defaults to the real Postgres writer. */
  readonly onEnqueued?: (job: EnqueuedJob) => Promise<void>;
}

export class JobProducer {
  private readonly redisUrl: string;
  private connection?: Redis;
  private connecting?: Promise<void>;
  private readonly queues = new Map<QueueName, Queue>();
  private readonly onEnqueued?: (job: EnqueuedJob) => Promise<void>;

  constructor(options: JobProducerOptions) {
    this.redisUrl = options.redisUrl;
    this.onEnqueued = options.onEnqueued;
  }

  private async queueFor(name: QueueName): Promise<Queue> {
    if (!this.connection || this.connection.status === 'end') {
      // HTTP producers must fail within a request budget. Workers keep their
      // independent blocking connections and retry policy.
      for (const queue of this.queues.values()) void queue.close().catch(() => {});
      this.queues.clear();
      const connection = new IORedis(this.redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        autoResendUnfulfilledCommands: false,
        connectTimeout: 1500,
        commandTimeout: 2500,
        retryStrategy: () => null,
      });
      connection.on('error', () => {});
      this.connection = connection;
      this.connecting = (async () => {
        // connectTimeout covers TCP establishment, not a peer that accepts TCP
        // and then never completes Redis's ready check.
        const timeout = setTimeout(() => connection.disconnect(), 1500);
        try {
          await connection.connect();
        } finally {
          clearTimeout(timeout);
        }
      })();
    }
    await this.connecting;
    const existing = this.queues.get(name);
    if (existing) return existing;
    const created = new Queue(name, {
      connection: this.connection,
      defaultJobOptions: jobOptionsFor(name),
    });
    created.on('error', () => {});
    this.queues.set(name, created);
    return created;
  }

  /**
   * Adds a job with a caller-supplied id, so the Postgres mirror and the Redis job
   * share one identifier (FR-11.2 makes them the same object to the user).
   */
  async enqueue(record: JobRecord): Promise<EnqueuedJob> {
    try {
      await (await this.queueFor(record.queue)).add(record.queue, record.payload, {
        jobId: record.id,
        attempts: record.maxAttempts,
      });
      const result: EnqueuedJob = { id: record.id, queue: record.queue, enqueued: true };
      await this.onEnqueued?.(result);
      return result;
    } catch (error) {
      return {
        id: record.id,
        queue: record.queue,
        enqueued: false,
        error: (error as Error).message,
      };
    }
  }

  /** Queue depth per queue, for the System Health screen (§3.10, NFR-SCAL.2). */
  async counts(): Promise<Partial<Record<QueueName, number>>> {
    const result: Partial<Record<QueueName, number>> = {};
    for (const name of Object.keys(QUEUE_POLICIES) as QueueName[]) {
      try {
        result[name] = await (await this.queueFor(name)).count();
      } catch {
        result[name] = 0;
      }
    }
    return result;
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
    this.connection?.disconnect();
    this.connection = undefined;
    this.connecting = undefined;
  }
}
