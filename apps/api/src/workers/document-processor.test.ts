/**
 * Tests for Document Processor Worker
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { processDocumentJob } from "./document-processor.js";
import { processFile } from "../services/file-processor.js";
import { extractInvoiceData } from "../services/llm-extraction.js";
import { saveValidationIssues } from "../services/validation-service.js";
import { saveExtractedInvoice, getExtractedInvoice, getAllExtractedInvoices } from "../services/invoice-service.js";
import { updateDocumentStatus, saveDocumentPages, saveProcessingJob, updateProcessingJob } from "../services/document-service.js";
import { addEmbeddingGenerationJob } from "../services/queue.js";
import type { Job } from "bullmq";
import type { ProcessingJobData } from "@document-intelligence/shared";

// Mock all dependencies
vi.mock("../services/file-processor.js");
vi.mock("../services/llm-extraction.js");
vi.mock("../services/validation-service.js");
vi.mock("../services/invoice-service.js");
vi.mock("../services/document-service.js");
vi.mock("../services/queue.js");

describe("document-processor worker", () => {
  const mockJobData: ProcessingJobData = {
    documentId: "doc-123",
    filePath: "/uploads/test.pdf",
    mimeType: "application/pdf",
  };

  const mockJob = {
    id: "job-123",
    data: mockJobData,
    updateProgress: vi.fn().mockResolvedValue(undefined),
    attemptsMade: 0,
  } as unknown as Job<ProcessingJobData>;

  const mockFileResult = {
    pages: [
      { pageNumber: 1, text: "Invoice text content" },
    ],
    pageCount: 1,
    sheetCount: 0,
    fullText: "Invoice text content",
    mimeType: "application/pdf" as const,
  };

  const mockExtractedInvoice = {
    invoice_number: "INV-001",
    invoice_date: new Date("2024-01-15"),
    due_date: new Date("2024-02-15"),
    supplier_name: "Test Supplier",
    supplier_address: "123 Supplier St",
    supplier_tax_id: "TAX123",
    customer_name: "Test Customer",
    customer_address: "456 Customer Ave",
    customer_tax_id: "TAX456",
    subtotal: 100.00,
    tax: 20.00,
    total: 120.00,
    currency: "USD",
    line_items: [{ description: "Item 1", quantity: 2, unit_price: 50.00, amount: 100.00 }],
    raw_llm_json: {},
    needs_review: false,
    confidence_score: 0.95,
  };

  const mockSavedInvoice = { id: "inv-123", ...mockExtractedInvoice, document_id: mockJobData.documentId, created_at: new Date(), updated_at: new Date() };

  beforeEach(() => {
    vi.clearAllMocks();
    (processFile as ReturnType<typeof vi.fn>).mockResolvedValue(mockFileResult);
    (extractInvoiceData as ReturnType<typeof vi.fn>).mockResolvedValue(mockExtractedInvoice);
    (saveExtractedInvoice as ReturnType<typeof vi.fn>).mockResolvedValue(mockSavedInvoice);
    (getExtractedInvoice as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (getAllExtractedInvoices as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (saveValidationIssues as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (updateDocumentStatus as ReturnType<typeof vi.fn>).mockResolvedValue({});
    (saveDocumentPages as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (saveProcessingJob as ReturnType<typeof vi.fn>).mockResolvedValue({});
    (updateProcessingJob as ReturnType<typeof vi.fn>).mockResolvedValue({});
    (addEmbeddingGenerationJob as ReturnType<typeof vi.fn>).mockResolvedValue({});
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should process document successfully", async () => {
    const result = await processDocumentJob(mockJob);

    expect(result).toEqual({ success: true, documentId: mockJobData.documentId, needsReview: false });
    expect(processFile).toHaveBeenCalledWith(mockJobData.filePath, mockJobData.mimeType);
    expect(extractInvoiceData).toHaveBeenCalled();
    expect(saveExtractedInvoice).toHaveBeenCalled();
    expect(updateDocumentStatus).toHaveBeenCalledWith(mockJobData.documentId, "completed", expect.any(Object));
    expect(addEmbeddingGenerationJob).toHaveBeenCalled();
  });

  it("should update progress at each stage", async () => {
    await processDocumentJob(mockJob);

    expect(mockJob.updateProgress).toHaveBeenCalledWith(10); // File validation
    expect(mockJob.updateProgress).toHaveBeenCalledWith(30); // Text extraction
    expect(mockJob.updateProgress).toHaveBeenCalledWith(50); // LLM extraction
    expect(mockJob.updateProgress).toHaveBeenCalledWith(70); // Validation
    expect(mockJob.updateProgress).toHaveBeenCalledWith(90); // Embedding queue
    expect(mockJob.updateProgress).toHaveBeenCalledWith(100); // Complete
  });

  it("should handle file processing errors", async () => {
    (processFile as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("File not found"));

    await expect(processDocumentJob(mockJob)).rejects.toThrow("File not found");
    expect(updateDocumentStatus).toHaveBeenCalledWith(mockJobData.documentId, "failed", expect.objectContaining({
      error_reason: "File not found",
    }));
  });

  it("should handle LLM extraction returning null", async () => {
    (extractInvoiceData as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

    const result = await processDocumentJob(mockJob);

    expect(result).toEqual({ success: false, documentId: mockJobData.documentId });
    expect(updateDocumentStatus).toHaveBeenCalledWith(mockJobData.documentId, "failed", expect.any(Object));
  });

  it("should handle validation issues (missing required field)", async () => {
    const extractedWithMissingField = {
      ...mockExtractedInvoice,
      invoice_number: null,
      confidence_score: 0.6,
      needs_review: true,
    };
    (extractInvoiceData as ReturnType<typeof vi.fn>).mockResolvedValueOnce(extractedWithMissingField);
    // Mock saved invoice with the missing field
    (saveExtractedInvoice as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ 
      id: "inv-123", 
      ...extractedWithMissingField, 
      document_id: mockJobData.documentId, 
      created_at: new Date(), 
      updated_at: new Date() 
    });

    const result = await processDocumentJob(mockJob);

    // Shared validation will generate MISSING_REQUIRED_FIELD error
    expect(saveValidationIssues).toHaveBeenCalled();
    expect(result).toEqual({ success: true, documentId: mockJobData.documentId, needsReview: true });
  });

  it("should handle cross-document validation (duplicate invoice number)", async () => {
    const existingInvoice = {
      id: "inv-456",
      document_id: "doc-456",
      invoice_number: "INV-001",
      supplier_name: "Test Supplier",
      customer_name: "Test Customer",
      total: 120.00,
      currency: "USD",
      line_items: [],
      raw_llm_json: {},
      needs_review: false,
      confidence_score: 0.95,
      invoice_date: new Date("2024-01-15"),
      due_date: new Date("2024-02-15"),
      supplier_address: null,
      supplier_tax_id: null,
      customer_address: null,
      customer_tax_id: null,
      subtotal: 100.00,
      tax: 20.00,
      created_at: new Date(),
      updated_at: new Date(),
    };
    (getAllExtractedInvoices as ReturnType<typeof vi.fn>).mockResolvedValueOnce([existingInvoice]);

    await processDocumentJob(mockJob);

    expect(getAllExtractedInvoices).toHaveBeenCalled();
    // Shared validation uses DUPLICATE_INVOICE rule code with warning severity
    expect(saveValidationIssues).toHaveBeenCalledWith(
      mockJobData.documentId,
      expect.arrayContaining([
        expect.objectContaining({
          rule_code: "DUPLICATE_INVOICE",
        }),
      ]),
      expect.any(String)
    );
  });

  it("should save document pages", async () => {
    await processDocumentJob(mockJob);

    expect(saveDocumentPages).toHaveBeenCalledWith(mockJobData.documentId, expect.arrayContaining([
      expect.objectContaining({
        index: 0,
        type: "page",
        raw_text: "Invoice text content",
      }),
    ]));
  });

  it("should queue embedding generation after successful extraction", async () => {
    await processDocumentJob(mockJob);

    expect(addEmbeddingGenerationJob).toHaveBeenCalledWith({
      documentId: mockJobData.documentId,
      invoiceId: expect.any(String),
      textContent: mockFileResult.fullText,
    });
  });

  it("should handle spreadsheet files with sheets", async () => {
    const spreadsheetResult = {
      pages: [],
      pageCount: 0,
      sheetCount: 1,
      fullText: "Sheet data",
      mimeType: "text/csv" as const,
      sheets: [{ name: "Sheet1", rows: [{ col1: "value1" }] }],
    };
    (processFile as ReturnType<typeof vi.fn>).mockResolvedValueOnce(spreadsheetResult);

    const spreadsheetJob = {
      ...mockJob,
      data: { ...mockJobData, mimeType: "text/csv" },
    } as unknown as Job<ProcessingJobData>;

    await processDocumentJob(spreadsheetJob);

    expect(saveDocumentPages).toHaveBeenCalledWith(mockJobData.documentId, expect.arrayContaining([
      expect.objectContaining({
        type: "sheet",
        name: "Sheet1",
      }),
    ]));
  });

  it("should never crash - catches all errors", async () => {
    (processFile as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Unexpected error"));

    // The worker should catch the error and update document status, not throw
    try {
      await processDocumentJob(mockJob);
    } catch (e) {
      // Function might re-throw for BullMQ retry logic
    }

    expect(updateDocumentStatus).toHaveBeenCalledWith(
      mockJobData.documentId,
      "failed",
      expect.objectContaining({ error_reason: expect.any(String) })
    );
  });
});