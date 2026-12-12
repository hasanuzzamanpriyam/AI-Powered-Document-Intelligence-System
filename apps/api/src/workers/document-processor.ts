/**
 * Document Processor Worker - BullMQ worker for documentProcessing queue
 * Process: validate file → extract text/OCR → save pages → LLM extraction → validation → cross-document verification → determine status → queue embedding
 */
import { Worker, Job } from "bullmq";
import { connection } from "../services/queue.js";
import { processFile } from "../services/file-processor.js";
import { extractInvoiceData } from "../services/llm-extraction.js";
import { saveValidationIssues } from "../services/validation-service.js";
import { saveExtractedInvoice, getExtractedInvoice, getAllExtractedInvoices } from "../services/invoice-service.js";
import { updateDocumentStatus, saveDocumentPages, saveProcessingJob, updateProcessingJob } from "../services/document-service.js";
import { addEmbeddingGenerationJob } from "../services/queue.js";
import { env } from "../config/env.js";
import { FINANCIAL_TOLERANCE, REQUIRED_INVOICE_FIELDS } from "@document-intelligence/shared";
import type { ProcessingJobData, ExtractedInvoice, LineItem, ValidationSeverity } from "@document-intelligence/shared";

// Job processor function
export async function processDocumentJob(job: Job<ProcessingJobData>): Promise<{ success: boolean; documentId: string; needsReview?: boolean }> {
  const { documentId, filePath, mimeType } = job.data;
  
  try {
    // Update job status to active
    await updateProcessingJob(job.id!, "active");
    
    // Progress: 10% - File validation
    await job.updateProgress(10);

    // Step 1: Process file (validate + extract text/OCR)
    const fileResult = await processFile(filePath, mimeType);
    
    // Progress: 30% - Text extraction complete
    await job.updateProgress(30);

    // Step 2: Save document pages/sheets
    const pagesToSave: Array<{
      index: number;
      type: "page" | "sheet";
      name: string | null;
      raw_text: string | null;
      parsed_rows: Record<string, unknown>[] | null;
    }> = fileResult.pages.map((page) => ({
      index: page.pageNumber - 1,
      type: "page" as const,
      name: null,
      raw_text: page.text,
      parsed_rows: null,
    }));

    // Add sheets if spreadsheet
    if (fileResult.sheets) {
      fileResult.sheets.forEach((sheet) => {
        // Generate readable text for this sheet
        const sheetText = sheet.rows.length > 0
          ? `Sheet: ${sheet.name}\n${JSON.stringify(sheet.rows, null, 2)}`
          : `Sheet: ${sheet.name} (empty)`;
        
        pagesToSave.push({
          index: 0,
          type: "sheet" as const,
          name: sheet.name,
          raw_text: sheetText,
          parsed_rows: sheet.rows,
        });
      });
    }

    await saveDocumentPages(documentId, pagesToSave);

    // Step 3: Update document with page/sheet counts
    await updateDocumentStatus(documentId, "processing", {
      page_count: fileResult.pageCount,
      sheet_count: fileResult.sheetCount,
    });

    // Progress: 50% - LLM extraction
    await job.updateProgress(50);

    // Step 4: LLM extraction
    const pagesForLLM: Array<{ pageNumber: number; text: string; sheetName?: string }> = fileResult.pages.map(p => ({
      pageNumber: p.pageNumber,
      text: p.text,
    }));
    
    // Add sheet data for LLM if spreadsheet
    if (fileResult.sheets) {
      fileResult.sheets.forEach(sheet => {
        pagesForLLM.push({
          pageNumber: 0,
          text: `Sheet: ${sheet.name}\n${JSON.stringify(sheet.rows)}`,
          sheetName: sheet.name,
        });
      });
    }

    const extractedData = await extractInvoiceData(fileResult.fullText, pagesForLLM);

    if (!extractedData) {
      // LLM extraction failed completely
      await updateDocumentStatus(documentId, "failed", {
        error_reason: "LLM extraction failed to return valid data",
        processed_at: new Date(),
      });
      await updateProcessingJob(job.id!, "failed", "LLM extraction failed");
      return { success: false, documentId };
    }

    // Type narrowing - extractedData is now non-null
    const invoiceData = extractedData;

    // Step 5: Save extracted invoice
    const savedInvoice = await saveExtractedInvoice(documentId, invoiceData);

    // Progress: 70% - Validation
    await job.updateProgress(70);

    // Step 6: Validation
    const validationIssues = validateInvoice(invoiceData, fileResult.fullText);
    
    if (validationIssues.length > 0) {
      await saveValidationIssues(documentId, validationIssues, savedInvoice.id);
    }

    // Step 7: Cross-document verification
    const crossDocIssues = await crossDocumentValidation(documentId, savedInvoice, invoiceData);
    
    if (crossDocIssues.length > 0) {
      await saveValidationIssues(documentId, crossDocIssues, savedInvoice.id);
    }

    // Step 8: Determine final status
    const hasErrors = [...validationIssues, ...crossDocIssues].some(i => i.severity === "error");
    const needsReview = invoiceData.needs_review || hasErrors;
    
    const finalStatus = needsReview ? "needs_review" : "completed";
    
    await updateDocumentStatus(documentId, finalStatus, {
      error_reason: hasErrors ? "Validation errors found" : null,
      processed_at: new Date(),
    });

    // Progress: 90% - Queue embedding
    await job.updateProgress(90);

    // Step 9: Queue embedding generation (only if not needs_review or if we have enough data)
    if (finalStatus === "completed" || invoiceData.confidence_score > 0.5) {
      await addEmbeddingGenerationJob({
        documentId,
        invoiceId: savedInvoice.id,
        textContent: fileResult.fullText,
      });
    }

    // Progress: 100% - Complete
    await job.updateProgress(100);
    await updateProcessingJob(job.id!, "completed", undefined, { success: true, invoiceId: savedInvoice.id });

    return { success: true, documentId, needsReview };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error(`Document processing failed for ${documentId}:`, error);
    
    // Mark document as failed
    await updateDocumentStatus(documentId, "failed", {
      error_reason: errorMessage,
      processed_at: new Date(),
    });
    
    await updateProcessingJob(job.id!, "failed", errorMessage);
    
    // Re-throw for BullMQ retry logic
    throw error;
  }
}

// Type for Worker options
import type { WorkerOptions } from "bullmq";

/**
 * Validate extracted invoice data
 */
function validateInvoice(
  invoiceData: NonNullable<Awaited<ReturnType<typeof extractInvoiceData>>>,
  fullText: string
): Array<{ rule_code: string; severity: ValidationSeverity; message: string; field_name: string | null }> {
  const issues: Array<{ rule_code: string; severity: ValidationSeverity; message: string; field_name: string | null }> = [];

  // Check required fields
  for (const field of REQUIRED_INVOICE_FIELDS) {
    const value = (invoiceData as any)[field];
    if (value === null || value === undefined || value === "") {
      issues.push({
        rule_code: "MISSING_REQUIRED_FIELD",
        severity: "error",
        message: `Required field '${field}' is missing`,
        field_name: field,
      });
    }
  }

  // Financial consistency check
  if (
    invoiceData.subtotal !== null &&
    invoiceData.tax !== null &&
    invoiceData.total !== null
  ) {
    const calculatedTotal = invoiceData.subtotal + invoiceData.tax;
    const difference = Math.abs(calculatedTotal - invoiceData.total);
    const tolerance = invoiceData.total * FINANCIAL_TOLERANCE;

    if (difference > tolerance) {
      issues.push({
        rule_code: "FINANCIAL_INCONSISTENCY",
        severity: "error",
        message: `Subtotal (${invoiceData.subtotal}) + Tax (${invoiceData.tax}) = ${calculatedTotal} does not match Total (${invoiceData.total})`,
        field_name: "total",
      });
    }
  }

  // Line items validation
  if (invoiceData.line_items.length === 0) {
    issues.push({
      rule_code: "NO_LINE_ITEMS",
      severity: "warning",
      message: "No line items found in invoice",
      field_name: "line_items",
    });
  } else {
    // Check line item amounts
    for (let i = 0; i < invoiceData.line_items.length; i++) {
      const item = invoiceData.line_items[i];
      const calculatedAmount = item.quantity * item.unit_price;
      if (Math.abs(calculatedAmount - item.amount) > 0.01) {
        issues.push({
          rule_code: "LINE_ITEM_CALCULATION_ERROR",
          severity: "warning",
          message: `Line item ${i + 1}: quantity (${item.quantity}) × unit_price (${item.unit_price}) = ${calculatedAmount} does not match amount (${item.amount})`,
          field_name: `line_items[${i}].amount`,
        });
      }
    }
  }

  // Date validation
  if (invoiceData.invoice_date && invoiceData.due_date) {
    if (invoiceData.due_date < invoiceData.invoice_date) {
      issues.push({
        rule_code: "INVALID_DUE_DATE",
        severity: "warning",
        message: "Due date is before invoice date",
        field_name: "due_date",
      });
    }
  }

  // Currency validation
  if (invoiceData.currency && invoiceData.currency.length !== 3) {
    issues.push({
      rule_code: "INVALID_CURRENCY",
      severity: "warning",
      message: `Currency code '${invoiceData.currency}' is not a valid 3-letter ISO code`,
      field_name: "currency",
    });
  }

  return issues;
}

/**
 * Cross-document validation to detect duplicates and inconsistencies
 */
async function crossDocumentValidation(
  documentId: string,
  savedInvoice: ExtractedInvoice,
  invoiceData: NonNullable<Awaited<ReturnType<typeof extractInvoiceData>>>
): Promise<Array<{ rule_code: string; severity: ValidationSeverity; message: string; field_name: string | null }>> {
  const issues: Array<{ rule_code: string; severity: ValidationSeverity; message: string; field_name: string | null }> = [];

  try {
    const allInvoices = await getAllExtractedInvoices();
    
    // Filter out current document
    const otherInvoices = allInvoices.filter((inv) => inv.document_id !== documentId);

    // Check for duplicate invoice numbers
    if (invoiceData.invoice_number) {
      const duplicates = otherInvoices.filter(
        (inv) => inv.invoice_number === invoiceData.invoice_number
      );
      
      if (duplicates.length > 0) {
        issues.push({
          rule_code: "DUPLICATE_INVOICE_NUMBER",
          severity: "error",
          message: `Invoice number '${invoiceData.invoice_number}' already exists in ${duplicates.length} other document(s)`,
          field_name: "invoice_number",
        });
      }
    }

    // Check for potential duplicate supplier + date + total combinations
    if (invoiceData.supplier_name && invoiceData.invoice_date && invoiceData.total !== null) {
      const potentialDuplicates = otherInvoices.filter((inv) => {
        const invDate = inv.invoice_date instanceof Date ? inv.invoice_date : inv.invoice_date ? new Date(inv.invoice_date) : null;
        const dataDate = invoiceData.invoice_date instanceof Date ? invoiceData.invoice_date : invoiceData.invoice_date ? new Date(invoiceData.invoice_date) : null;
        return (
          inv.supplier_name === invoiceData.supplier_name &&
          invDate?.toISOString().split("T")[0] === dataDate?.toISOString().split("T")[0] &&
          inv.total === invoiceData.total
        );
      });

      if (potentialDuplicates.length > 0) {
        issues.push({
          rule_code: "POTENTIAL_DUPLICATE_INVOICE",
          severity: "warning",
          message: `Potential duplicate: Same supplier (${invoiceData.supplier_name}), date, and total found in ${potentialDuplicates.length} other document(s)`,
          field_name: null,
        });
      }
    }

  } catch (error) {
    console.error("Cross-document validation error:", error);
    // Don't fail the job for cross-doc validation errors
  }

  return issues;
}

// Create and export the worker
const workerOptions: WorkerOptions = {
  connection,
  concurrency: env.QUEUE_CONCURRENCY,
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 50 },
};

export const documentProcessorWorker = process.env.NODE_ENV === "test"
  ? (null as unknown as Worker<ProcessingJobData>)
  : new Worker<ProcessingJobData>(
      "documentProcessing",
      processDocumentJob,
      workerOptions
    );

// Error handling
documentProcessorWorker?.on("error", (err) => {
  console.error("Document processor worker error:", err);
});

documentProcessorWorker?.on("failed", (job, err) => {
  console.error(`Document processing job ${job?.id} failed:`, err);
});