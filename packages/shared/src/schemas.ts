/**
 * Zod validation schemas for the Document Intelligence System
 */
import { z } from "zod";
import type {
  SupportedMimeType,
  DocumentStatus,
  ValidationSeverity,
  JobStatus,
} from "./constants.js";

export const uuidSchema = z.string().uuid();

export const paginationSchema = z.object({
  page: z.number().int().positive().default(1),
  page_size: z.number().int().positive().max(100).default(20),
});

export const dateRangeSchema = z.object({
  date_from: z.date().optional(),
  date_to: z.date().optional(),
});

export const supportedMimeTypeSchema = z.enum([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/tiff",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
]) as z.ZodType<SupportedMimeType>;

const documentStatusSchema = z.enum([
  "pending",
  "processing",
  "completed",
  "failed",
  "needs_review",
]) as z.ZodType<DocumentStatus>;

const validationSeveritySchema = z.enum(["info", "warning", "error"]) as z.ZodType<ValidationSeverity>;

const jobStatusSchema = z.enum([
  "waiting",
  "active",
  "completed",
  "failed",
  "delayed",
]) as z.ZodType<JobStatus>;

export const documentSchema = z.object({
  id: uuidSchema,
  filename: z.string().min(1),
  original_name: z.string().min(1),
  mime_type: supportedMimeTypeSchema,
  file_size: z.number().int().positive(),
  storage_path: z.string().min(1),
  status: documentStatusSchema,
  error_reason: z.string().nullable(),
  page_count: z.number().int().nullable(),
  sheet_count: z.number().int().nullable(),
  created_at: z.date(),
  updated_at: z.date(),
  processed_at: z.date().nullable(),
});

export const createDocumentSchema = documentSchema.omit({
  id: true,
  created_at: true,
  updated_at: true,
  processed_at: true,
});

export const updateDocumentStatusSchema = z.object({
  status: documentStatusSchema,
  error_reason: z.string().nullable().optional(),
  page_count: z.number().int().nullable().optional(),
  sheet_count: z.number().int().nullable().optional(),
  processed_at: z.date().nullable().optional(),
});

export const documentPageOrSheetSchema = z.object({
  id: uuidSchema,
  document_id: uuidSchema,
  index: z.number().int().nonnegative(),
  type: z.enum(["page", "sheet"]),
  name: z.string().nullable(),
  raw_text: z.string().nullable(),
  parsed_rows: z.array(z.record(z.unknown())).nullable(),
  created_at: z.date(),
});

export const lineItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().positive().nullable(),
  unit_price: z.number().nonnegative().nullable(),
  amount: z.number().nonnegative().nullable(),
});

export const extractedInvoiceSchema = z.object({
  id: uuidSchema,
  document_id: uuidSchema,
  invoice_number: z.string().min(1),
  invoice_date: z.date(),
  due_date: z.date().nullable(),
  supplier_name: z.string().min(1),
  supplier_address: z.string().nullable(),
  supplier_tax_id: z.string().nullable(),
  customer_name: z.string().min(1),
  customer_address: z.string().nullable(),
  customer_tax_id: z.string().nullable(),
  subtotal: z.number().nonnegative().nullable(),
  tax: z.number().nonnegative().nullable(),
  total: z.number().nonnegative().nullable(),
  currency: z.string().length(3),
  line_items: z.array(lineItemSchema),
  raw_llm_json: z.record(z.unknown()),
  needs_review: z.boolean(),
  confidence_score: z.number().min(0).max(1).nullable(),
  created_at: z.date(),
  updated_at: z.date(),
});

export const createExtractedInvoiceSchema = extractedInvoiceSchema.omit({
  id: true,
  created_at: true,
  updated_at: true,
});

export const validationIssueSchema = z.object({
  id: uuidSchema,
  document_id: uuidSchema,
  rule_code: z.string().min(1),
  severity: validationSeveritySchema,
  message: z.string().min(1),
  field_name: z.string().nullable(),
  resolved: z.boolean(),
  created_at: z.date(),
  resolved_at: z.date().nullable(),
});

export const createValidationIssueSchema = validationIssueSchema.omit({
  id: true,
  created_at: true,
  resolved_at: true,
});

export const resolveValidationIssueSchema = z.object({
  resolved: z.literal(true),
  resolved_at: z.date(),
});

export const documentCorrectionSchema = z.object({
  id: uuidSchema,
  document_id: uuidSchema,
  field_path: z.string().min(1),
  old_value: z.union([z.string(), z.number()]).nullable(),
  new_value: z.union([z.string(), z.number()]).nullable(),
  corrected_at: z.date(),
});

export const createDocumentCorrectionSchema = documentCorrectionSchema.omit({
  id: true,
  corrected_at: true,
});

export const documentEmbeddingSchema = z.object({
  id: uuidSchema,
  document_id: uuidSchema,
  embedding: z.array(z.number()).length(768),
  content_summary: z.string().min(1),
  created_at: z.date(),
});

export const processingJobDataSchema = z.object({
  documentId: uuidSchema,
  filePath: z.string().min(1),
  mimeType: supportedMimeTypeSchema,
});

export const embeddingJobDataSchema = z.object({
  documentId: uuidSchema,
  invoiceId: uuidSchema,
  textContent: z.string().min(1),
});

export const searchFiltersSchema = z.object({
  supplier_name: z.string().optional(),
  customer_name: z.string().optional(),
  date_from: z.date().optional(),
  date_to: z.date().optional(),
  status: documentStatusSchema.optional(),
  needs_review: z.boolean().optional(),
  min_amount: z.number().optional(),
  max_amount: z.number().optional(),
  currency: z.string().length(3).optional(),
});

export const semanticSearchQuerySchema = z.object({
  query: z.string().min(1),
  filters: searchFiltersSchema.optional(),
  limit: z.number().int().positive().max(100).optional(),
  threshold: z.number().min(0).max(1).optional(),
});

export const apiResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.boolean(),
    data: dataSchema.optional(),
    error: z.string().optional(),
  });

export const paginatedResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    data: z.array(dataSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    total_pages: z.number().int().nonnegative(),
  });