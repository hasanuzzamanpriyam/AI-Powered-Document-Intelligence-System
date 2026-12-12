/**
 * Shared constants for the Document Intelligence System
 */

export const SUPPORTED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/tiff",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
] as const;

export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

export const SUPPORTED_EXTENSIONS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".tiff",
  ".tif",
  ".xlsx",
  ".xls",
  ".csv",
] as const;

export const FILE_TYPE_CATEGORIES = {
  pdf: ["application/pdf"],
  image: ["image/jpeg", "image/png", "image/tiff"],
  spreadsheet: [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "text/csv",
  ],
} as const;

export const DOCUMENT_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
  "needs_review",
] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const VALIDATION_SEVERITIES = ["info", "warning", "error"] as const;

export type ValidationSeverity = (typeof VALIDATION_SEVERITIES)[number];

export const JOB_STATUSES = [
  "waiting",
  "active",
  "completed",
  "failed",
  "delayed",
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const REQUIRED_INVOICE_FIELDS = [
  "invoice_number",
  "invoice_date",
  "supplier_name",
  "customer_name",
  "total",
  "currency",
] as const;

export const FINANCIAL_TOLERANCE = 0.02;

export const EMBEDDING_DIMENSION = 768;

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export const QUEUE_NAMES = {
  documentProcessing: "documentProcessing",
  embeddingGeneration: "embeddingGeneration",
} as const;