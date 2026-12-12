/**
 * Tests for Document Service
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createDocumentRecord, updateDocumentStatus, saveDocumentPages, getDocument, getDocumentPages, getDocuments, saveProcessingJob, updateProcessingJob } from "./document-service.js";
import { query, transaction, closePool } from "../db/client.js";
import type { Document, DocumentPageOrSheet, ProcessingJobData } from "@document-intelligence/shared";
import { randomUUID } from "crypto";

// Mock the database
vi.mock("../db/client.js", () => ({
  query: vi.fn(),
  transaction: vi.fn(),
  closePool: vi.fn(),
}));

describe("document-service", () => {
  const mockDocumentId = randomUUID();
  const mockJobId = "test-job-123";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    vi.resetAllMocks();
  });

  describe("createDocumentRecord", () => {
    it("should create a document record and return it", async () => {
      const mockDoc: Document = {
        id: mockDocumentId,
        filename: "test.pdf",
        original_name: "original.pdf",
        mime_type: "application/pdf",
        file_size: 1024,
        storage_path: "/uploads/test.pdf",
        status: "pending",
        error_reason: null,
        page_count: null,
        sheet_count: null,
        created_at: new Date(),
        updated_at: new Date(),
        processed_at: null,
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockDoc] });

      const result = await createDocumentRecord({
        filename: "test.pdf",
        original_name: "original.pdf",
        mime_type: "application/pdf",
        file_size: 1024,
        storage_path: "/uploads/test.pdf",
      });

      expect(result).toEqual(mockDoc);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO documents"),
        expect.arrayContaining(["test.pdf", "original.pdf", "application/pdf", 1024, "/uploads/test.pdf"])
      );
    });

    it("should throw on database error", async () => {
      (query as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("DB error"));

      await expect(createDocumentRecord({
        filename: "test.pdf",
        original_name: "original.pdf",
        mime_type: "application/pdf",
        file_size: 1024,
        storage_path: "/uploads/test.pdf",
      })).rejects.toThrow("DB error");
    });
  });

  describe("updateDocumentStatus", () => {
    it("should update document status and return updated document", async () => {
      const mockDoc: Document = {
        id: mockDocumentId,
        filename: "test.pdf",
        original_name: "original.pdf",
        mime_type: "application/pdf",
        file_size: 1024,
        storage_path: "/uploads/test.pdf",
        status: "processing",
        error_reason: null,
        page_count: 5,
        sheet_count: 0,
        created_at: new Date(),
        updated_at: new Date(),
        processed_at: null,
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockDoc] });

      const result = await updateDocumentStatus(mockDocumentId, "processing", {
        page_count: 5,
        sheet_count: 0,
      });

      expect(result).toEqual(mockDoc);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE documents"),
        expect.arrayContaining(["processing", 5, 0, mockDocumentId])
      );
    });

    it("should update error_reason when provided", async () => {
      const mockDoc: Document = {
        id: mockDocumentId,
        filename: "test.pdf",
        original_name: "original.pdf",
        mime_type: "application/pdf",
        file_size: 1024,
        storage_path: "/uploads/test.pdf",
        status: "failed",
        error_reason: "Processing failed",
        page_count: null,
        sheet_count: null,
        created_at: new Date(),
        updated_at: new Date(),
        processed_at: new Date(),
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockDoc] });

      const result = await updateDocumentStatus(mockDocumentId, "failed", {
        error_reason: "Processing failed",
      });

      expect(result).not.toBeNull();
      expect(result!.error_reason).toBe("Processing failed");
      expect(result!.status).toBe("failed");
    });
  });

  describe("saveDocumentPages", () => {
    it("should save pages for a document", async () => {
      const pages: DocumentPageOrSheet[] = [
        {
          id: randomUUID(),
          document_id: mockDocumentId,
          index: 0,
          type: "page",
          name: null,
          raw_text: "Page 1 text",
          parsed_rows: null,
          created_at: new Date(),
        },
        {
          id: randomUUID(),
          document_id: mockDocumentId,
          index: 1,
          type: "page",
          name: null,
          raw_text: "Page 2 text",
          parsed_rows: null,
          created_at: new Date(),
        },
      ];

      (transaction as ReturnType<typeof vi.fn>).mockImplementation(async (callback) => {
        const mockClient = {
          query: vi.fn().mockResolvedValue({ rows: pages }),
        };
        return callback(mockClient as any);
      });

      const result = await saveDocumentPages(mockDocumentId, [
        { index: 0, type: "page", name: null, raw_text: "Page 1 text", parsed_rows: null },
        { index: 1, type: "page", name: null, raw_text: "Page 2 text", parsed_rows: null },
      ]);

      expect(result).toHaveLength(2);
      expect(transaction).toHaveBeenCalled();
    });
  });

  describe("getDocument", () => {
    it("should return document by ID", async () => {
      const mockDoc: Document = {
        id: mockDocumentId,
        filename: "test.pdf",
        original_name: "original.pdf",
        mime_type: "application/pdf",
        file_size: 1024,
        storage_path: "/uploads/test.pdf",
        status: "completed",
        error_reason: null,
        page_count: 5,
        sheet_count: 0,
        created_at: new Date(),
        updated_at: new Date(),
        processed_at: new Date(),
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockDoc] });

      const result = await getDocument(mockDocumentId);

      expect(result).toEqual(mockDoc);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("SELECT * FROM documents WHERE id = $1"),
        [mockDocumentId]
      );
    });

    it("should return null for non-existent document", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [] });

      const result = await getDocument(randomUUID());

      expect(result).toBeNull();
    });
  });

  describe("getDocumentPages", () => {
    it("should return pages for a document", async () => {
      const mockPages: DocumentPageOrSheet[] = [
        {
          id: randomUUID(),
          document_id: mockDocumentId,
          index: 0,
          type: "page",
          name: null,
          raw_text: "Page 1 text",
          parsed_rows: null,
          created_at: new Date(),
        },
      ];

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: mockPages });

      const result = await getDocumentPages(mockDocumentId);

      expect(result).toEqual(mockPages);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("SELECT * FROM document_pages_or_sheets WHERE document_id = $1"),
        [mockDocumentId]
      );
    });
  });

  describe("getDocuments", () => {
    it("should return paginated documents with filters", async () => {
      const mockDocs: Document[] = [
        {
          id: mockDocumentId,
          filename: "test.pdf",
          original_name: "original.pdf",
          mime_type: "application/pdf",
          file_size: 1024,
          storage_path: "/uploads/test.pdf",
          status: "completed",
          error_reason: null,
          page_count: 5,
          sheet_count: 0,
          created_at: new Date(),
          updated_at: new Date(),
          processed_at: new Date(),
        },
      ];

      (query as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce({ rows: [{ count: "1" }] }) // count
        .mockResolvedValueOnce({ rows: mockDocs }); // documents

      const result = await getDocuments({ status: "completed" }, 1, 20);

      expect(result.data).toEqual(mockDocs);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.page_size).toBe(20);
    });
  });

  describe("saveProcessingJob", () => {
    it("should save processing job record", async () => {
      const mockJob = {
        id: randomUUID(),
        job_id: mockJobId,
        queue_name: "documentProcessing",
        document_id: mockDocumentId,
        job_type: "process-document",
        status: "waiting",
        progress: 0,
        error_message: null,
        payload: { documentId: mockDocumentId, filePath: "/test.pdf", mimeType: "application/pdf" },
        result: null,
        started_at: null,
        completed_at: null,
        created_at: new Date(),
        updated_at: new Date(),
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockJob] });

      const result = await saveProcessingJob(mockDocumentId, mockJobId, "documentProcessing");

      expect(result).toEqual(mockJob);
      expect(query).toHaveBeenCalled();
    });
  });

  describe("updateProcessingJob", () => {
    it("should update processing job status", async () => {
      const mockJob = {
        id: randomUUID(),
        job_id: mockJobId,
        queue_name: "documentProcessing",
        document_id: mockDocumentId,
        job_type: "process-document",
        status: "completed",
        progress: 100,
        error_message: null,
        payload: { documentId: mockDocumentId, filePath: "/test.pdf", mimeType: "application/pdf" },
        result: { success: true },
        started_at: new Date(),
        completed_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockJob] });

      const result = await updateProcessingJob(mockJobId, "completed", undefined, { success: true });

      expect(result.status).toBe("completed");
      expect(result.progress).toBe(100);
      expect(query).toHaveBeenCalled();
    });

    it("should update processing job with error", async () => {
      const mockJob = {
        id: randomUUID(),
        job_id: mockJobId,
        queue_name: "documentProcessing",
        document_id: mockDocumentId,
        job_type: "process-document",
        status: "failed",
        progress: 0,
        error_message: "Processing failed",
        payload: { documentId: mockDocumentId, filePath: "/test.pdf", mimeType: "application/pdf" },
        result: null,
        started_at: new Date(),
        completed_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockJob] });

      const result = await updateProcessingJob(mockJobId, "failed", "Processing failed");

      expect(result.status).toBe("failed");
      expect(result.error_message).toBe("Processing failed");
    });
  });
});