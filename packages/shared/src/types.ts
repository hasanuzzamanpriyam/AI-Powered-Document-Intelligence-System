/**
 * Shared TypeScript types for the Document Intelligence System
 */
import type {
  SupportedMimeType,
  DocumentStatus,
  ValidationSeverity,
  JobStatus,
} from "./constants.js";

export type {
  SupportedMimeType,
  DocumentStatus,
  ValidationSeverity,
  JobStatus,
};

export interface Document {
  id: string;
  filename: string;
  original_name: string;
  mime_type: SupportedMimeType;
  file_size: number;
  storage_path: string;
  status: DocumentStatus;
  error_reason: string | null;
  page_count: number | null;
  sheet_count: number | null;
  created_at: Date;
  updated_at: Date;
  processed_at: Date | null;
}

export interface DocumentPageOrSheet {
  id: string;
  document_id: string;
  index: number;
  type: "page" | "sheet";
  name: string | null;
  raw_text: string | null;
  parsed_rows: Record<string, unknown>[] | null;
  created_at: Date;
}

export interface LineItem {
  description: string;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
}

export interface ExtractedInvoice {
  id: string;
  document_id: string;
  invoice_number: string;
  invoice_date: Date;
  due_date: Date | null;
  supplier_name: string;
  supplier_address: string | null;
  supplier_tax_id: string | null;
  customer_name: string;
  customer_address: string | null;
  customer_tax_id: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  currency: string;
  line_items: LineItem[];
  raw_llm_json: Record<string, unknown>;
  needs_review: boolean;
  confidence_score: number | null;
  created_at: Date;
  updated_at: Date;
}

export interface ValidationIssue {
  id: string;
  document_id: string;
  rule_code: string;
  severity: ValidationSeverity;
  message: string;
  field_name: string | null;
  resolved: boolean;
  created_at: Date;
  resolved_at: Date | null;
}

export interface DocumentCorrection {
  id: string;
  document_id: string;
  field_path: string;
  old_value: string | number | null;
  new_value: string | number | null;
  corrected_at: Date;
}

export interface DocumentEmbedding {
  id: string;
  document_id: string;
  embedding: number[]; // EMBEDDING_DIMENSION length
  content_summary: string;
  created_at: Date;
}

export interface ProcessingJobData {
  documentId: string;
  filePath: string;
  mimeType: SupportedMimeType;
}

export interface EmbeddingJobData {
  documentId: string;
  invoiceId: string;
  textContent: string;
}

export interface SearchFilters {
  supplier_name?: string;
  customer_name?: string;
  date_from?: Date;
  date_to?: Date;
  status?: DocumentStatus;
  needs_review?: boolean;
  min_amount?: number;
  max_amount?: number;
  currency?: string;
}

export interface SemanticSearchQuery {
  query: string;
  filters?: SearchFilters;
  limit?: number;
  threshold?: number;
}

export interface SearchResult {
  invoice: ExtractedInvoice;
  document: Document;
  score: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}