/**
 * Embedding Generator Worker - BullMQ worker for embeddingGeneration queue
 * Generate embedding for document text and save to document_embeddings table
 */
import { Worker, Job } from "bullmq";
import type { WorkerOptions } from "bullmq";
import { connection } from "../services/queue.js";
import { generateEmbedding } from "../services/embedding-service.js";
import { query } from "../db/client.js";
import { env } from "../config/env.js";
import { EMBEDDING_DIMENSION } from "@document-intelligence/shared";
import type { EmbeddingJobData } from "@document-intelligence/shared";

// Job processor function
export async function processEmbeddingJob(job: Job<EmbeddingJobData>): Promise<{ success: boolean; documentId: string }> {
  const { documentId, invoiceId, textContent } = job.data;

  try {
    // Progress: 10% - Starting
    await job.updateProgress(10);

    // Step 1: Generate embedding
    const embedding = await generateEmbedding(textContent);

    // Validate dimension
    if (embedding.length !== EMBEDDING_DIMENSION) {
      throw new Error(`Expected ${EMBEDDING_DIMENSION} dimensions, got ${embedding.length}`);
    }

    // Progress: 50% - Embedding generated
    await job.updateProgress(50);

    // Step 2: Create content summary (first 500 chars)
    const contentSummary = textContent.substring(0, 500);

    // Step 3: Save to database (upsert by document_id)
    const vectorLiteral = `[${embedding.join(",")}]`;
    await query(
      `INSERT INTO document_embeddings (document_id, embedding, content_summary)
       VALUES ($1, $2::vector, $3)
       ON CONFLICT (document_id) DO UPDATE SET
         embedding = EXCLUDED.embedding,
         content_summary = EXCLUDED.content_summary
       RETURNING *`,
      [documentId, vectorLiteral, contentSummary]
    );

    // Progress: 100% - Complete
    await job.updateProgress(100);

    return { success: true, documentId };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error(`Embedding generation failed for document ${documentId}:`, error);
    throw error;
  }
}

// Create and export the worker
const workerOptions: WorkerOptions = {
  connection,
  concurrency: env.QUEUE_CONCURRENCY,
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 50 },
};

export const embeddingGeneratorWorker = process.env.NODE_ENV === "test"
  ? (null as unknown as Worker<EmbeddingJobData>)
  : new Worker<EmbeddingJobData>(
      "embeddingGeneration",
      processEmbeddingJob,
      workerOptions
    );

// Error handling
embeddingGeneratorWorker?.on("error", (err) => {
  console.error("Embedding generator worker error:", err);
});

embeddingGeneratorWorker?.on("failed", (job, err) => {
  console.error(`Embedding generation job ${job?.id} failed:`, err);
});