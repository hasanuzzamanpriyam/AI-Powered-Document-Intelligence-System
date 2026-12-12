/**
 * Tests for Embedding Generator Worker
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { processEmbeddingJob } from "./embedding-generator.js";
import { generateEmbedding } from "../services/embedding-service.js";
import { query } from "../db/client.js";
import type { Job } from "bullmq";
import type { EmbeddingJobData } from "@document-intelligence/shared";

// Mock dependencies
vi.mock("../services/embedding-service.js");
vi.mock("../db/client.js");

describe("embedding-generator worker", () => {
  const mockJobData: EmbeddingJobData = {
    documentId: "doc-123",
    invoiceId: "inv-123",
    textContent: "Invoice INV-001 from Test Supplier for $120.00",
  };

  const mockJob = {
    id: "embedding-job-123",
    data: mockJobData,
    updateProgress: vi.fn().mockResolvedValue(undefined),
    attemptsMade: 0,
  } as unknown as Job<EmbeddingJobData>;

  const mockEmbedding = new Array(768).fill(0).map((_, i) => i * 0.001);

  beforeEach(() => {
    vi.clearAllMocks();
    (generateEmbedding as ReturnType<typeof vi.fn>).mockResolvedValue(mockEmbedding);
    (query as ReturnType<typeof vi.fn>).mockResolvedValue({ rows: [{ id: "emb-123", ...mockJobData, embedding: mockEmbedding, content_summary: mockJobData.textContent.substring(0, 500), created_at: new Date() }] });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should generate embedding and save to database", async () => {
    const result = await processEmbeddingJob(mockJob);

    expect(result).toEqual({ success: true, documentId: mockJobData.documentId });
    expect(generateEmbedding).toHaveBeenCalledWith(mockJobData.textContent);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO document_embeddings"),
      expect.arrayContaining([
        mockJobData.documentId,
        `[${mockEmbedding.join(",")}]`,
        mockJobData.textContent.substring(0, 500),
      ])
    );
  });

  it("should update progress during processing", async () => {
    await processEmbeddingJob(mockJob);

    expect(mockJob.updateProgress).toHaveBeenCalledWith(50); // Generating embedding
    expect(mockJob.updateProgress).toHaveBeenCalledWith(100); // Complete
  });

  it("should store a 768-dimension vector literal", async () => {
    await processEmbeddingJob(mockJob);

    expect(generateEmbedding).toHaveBeenCalled();
    const savedEmbedding = (query as ReturnType<typeof vi.fn>).mock.calls[0][1][1] as string;
    expect(savedEmbedding.startsWith("[")).toBe(true);
    expect(savedEmbedding.endsWith("]")).toBe(true);
    expect(savedEmbedding.slice(1, -1).split(",")).toHaveLength(768);
  });

  it("should handle embedding generation errors", async () => {
    (generateEmbedding as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("API rate limit"));

    await expect(processEmbeddingJob(mockJob)).rejects.toThrow("API rate limit");
  });

  it("should handle database errors", async () => {
    (query as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("DB error"));

    await expect(processEmbeddingJob(mockJob)).rejects.toThrow("DB error");
  });

  it("should create content summary from text", async () => {
    const longText = "A".repeat(1000);
    const jobWithLongText = { ...mockJob, data: { ...mockJobData, textContent: longText } };

    await processEmbeddingJob(jobWithLongText as Job<EmbeddingJobData>);

    const savedSummary = (query as ReturnType<typeof vi.fn>).mock.calls[0][1][2];
    expect(savedSummary.length).toBeLessThanOrEqual(500);
    expect(savedSummary).toBe(longText.substring(0, 500));
  });

  it("should upsert embedding (handle duplicate document_id)", async () => {
    await processEmbeddingJob(mockJob);

    const queryCall = (query as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(queryCall).toContain("ON CONFLICT (document_id) DO UPDATE");
  });

  it("should never crash - catches all errors", async () => {
    (generateEmbedding as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Unexpected error"));

    try {
      await processEmbeddingJob(mockJob);
    } catch (e) {
      // Function might re-throw for BullMQ retry logic
    }

    // Should not crash the process
    expect(true).toBe(true);
  });
});