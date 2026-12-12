/**
 * BullMQ queue service for document processing and embedding generation
 */
import { Queue, QueueEvents, Job } from 'bullmq';
import Redis from 'ioredis';
import { env } from '../config/env.js';
import type { ProcessingJobData, EmbeddingJobData } from '@document-intelligence/shared';

// ioredis v5+ default export is the Redis class
const RedisClient = (Redis as any).default || Redis;
const isTest = env.NODE_ENV === 'test';

export const connection = isTest
  ? ({ on: () => undefined, quit: async () => undefined } as any)
  : new RedisClient(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
    });

if (!isTest) {
  connection.on('error', (err: Error) => {
    console.error('Redis connection error:', err);
  });
  connection.on('connect', () => {
    console.log('Redis connected for queues');
  });
}

// Default job options
const defaultJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 2000,
  },
  removeOnComplete: 100,
  removeOnFail: 50,
  timeout: env.JOB_TIMEOUT,
};

// Queue names from shared constants
const QUEUE_NAMES = {
  documentProcessing: 'documentProcessing',
  embeddingGeneration: 'embeddingGeneration',
} as const;

// Create queues (noop-ish in tests via dummy connection)
export const documentProcessingQueue = new Queue<ProcessingJobData>(
  QUEUE_NAMES.documentProcessing,
  { connection, defaultJobOptions }
);

export const embeddingGenerationQueue = new Queue<EmbeddingJobData>(
  QUEUE_NAMES.embeddingGeneration,
  { connection, defaultJobOptions }
);

// Queue events for monitoring (skip in tests to avoid Redis side effects)
export const documentProcessingEvents = isTest ? (null as any) : new QueueEvents(QUEUE_NAMES.documentProcessing, { connection });
export const embeddingGenerationEvents = isTest ? (null as any) : new QueueEvents(QUEUE_NAMES.embeddingGeneration, { connection });

if (!isTest && documentProcessingEvents && embeddingGenerationEvents) {
  documentProcessingEvents.on('completed', ({ jobId, returnvalue }: { jobId: string; returnvalue: unknown }) => {
    console.log(`Document processing job ${jobId} completed`, returnvalue);
  });
  documentProcessingEvents.on('failed', ({ jobId, failedReason }: { jobId: string; failedReason: string }) => {
    console.error(`Document processing job ${jobId} failed:`, failedReason);
  });
  embeddingGenerationEvents.on('completed', ({ jobId, returnvalue }: { jobId: string; returnvalue: unknown }) => {
    console.log(`Embedding generation job ${jobId} completed`, returnvalue);
  });
  embeddingGenerationEvents.on('failed', ({ jobId, failedReason }: { jobId: string; failedReason: string }) => {
    console.error(`Embedding generation job ${jobId} failed:`, failedReason);
  });
}

/**
 * Add a document processing job to the queue
 */
export async function addDocumentProcessingJob(
  data: ProcessingJobData
): Promise<Job<ProcessingJobData>> {
  return documentProcessingQueue.add('process-document', data);
}

/**
 * Add an embedding generation job to the queue
 */
export async function addEmbeddingGenerationJob(
  data: EmbeddingJobData
): Promise<Job<EmbeddingJobData>> {
  return embeddingGenerationQueue.add('generate-embeddings', data);
}

/**
 * Close all queue connections gracefully
 */
export async function closeQueues(): Promise<void> {
  await Promise.all([
    documentProcessingQueue.close(),
    embeddingGenerationQueue.close(),
    documentProcessingEvents.close(),
    embeddingGenerationEvents.close(),
    connection.quit(),
  ]);
}

/**
 * Get queue statistics
 */
export async function getQueueStats(): Promise<{
  documentProcessing: { waiting: number; active: number; completed: number; failed: number };
  embeddingGeneration: { waiting: number; active: number; completed: number; failed: number };
}> {
  const [docStats, embStats] = await Promise.all([
    documentProcessingQueue.getJobCounts(),
    embeddingGenerationQueue.getJobCounts(),
  ]);

  // getJobCounts returns Record<string, number> but we need specific keys
  return {
    documentProcessing: {
      waiting: docStats.waiting || 0,
      active: docStats.active || 0,
      completed: docStats.completed || 0,
      failed: docStats.failed || 0,
    },
    embeddingGeneration: {
      waiting: embStats.waiting || 0,
      active: embStats.active || 0,
      completed: embStats.completed || 0,
      failed: embStats.failed || 0,
    },
  };
}