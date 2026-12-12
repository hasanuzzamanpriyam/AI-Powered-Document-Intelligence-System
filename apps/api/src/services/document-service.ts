/**
 * Document Service - Database operations for documents
 */
import { query, transaction } from "../db/client.js";
import { randomUUID } from "crypto";
import type { Document, DocumentPageOrSheet, ProcessingJobData } from "@document-intelligence/shared";

interface CreateDocumentData {
  filename: string;
  original_name: string;
  mime_type: string;
  file_size: number;
  storage_path: string;
}

const DOCUMENT_SELECT = `
  id, filename, original_filename AS original_name, mime_type, file_size, storage_path,
  status, error_reason, page_count, sheet_count, created_at, updated_at, processed_at
`;

interface UpdateDocumentStatusData {
  error_reason?: string | null;
  page_count?: number | null;
  sheet_count?: number | null;
  processed_at?: Date | null;
}

interface SavePageData {
  index: number;
  type: "page" | "sheet";
  name: string | null;
  raw_text: string | null;
  parsed_rows: Record<string, unknown>[] | null;
}

interface GetDocumentsFilters {
  status?: Document["status"];
  mime_type?: string;
  date_from?: Date;
  date_to?: Date;
}

interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

/**
 * Create a new document record
 */
export async function createDocumentRecord(data: CreateDocumentData): Promise<Document> {
  const id = randomUUID();
  const now = new Date();

  const result = await query<Document>(
    `INSERT INTO documents (id, filename, original_filename, mime_type, file_size, storage_path, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $7)
     RETURNING ${DOCUMENT_SELECT}`,
    [id, data.filename, data.original_name, data.mime_type, data.file_size, data.storage_path, now]
  );

  return result.rows[0];
}

/**
 * Update document status and optional fields
 */
export async function updateDocumentStatus(
  documentId: string,
  status: Document["status"],
  updates: UpdateDocumentStatusData = {}
): Promise<Document | null> {
  const fields: string[] = ["status = $2", "updated_at = NOW()"];
  const params: unknown[] = [documentId, status];
  let paramIndex = 3;

  if (updates.error_reason !== undefined) {
    fields.push(`error_reason = $${paramIndex++}`);
    params.push(updates.error_reason);
  }
  if (updates.page_count !== undefined) {
    fields.push(`page_count = $${paramIndex++}`);
    params.push(updates.page_count);
  }
  if (updates.sheet_count !== undefined) {
    fields.push(`sheet_count = $${paramIndex++}`);
    params.push(updates.sheet_count);
  }
  if (updates.processed_at !== undefined) {
    fields.push(`processed_at = $${paramIndex++}`);
    params.push(updates.processed_at);
  }

  const result = await query<Document>(
    `UPDATE documents SET ${fields.join(", ")} WHERE id = $1 RETURNING ${DOCUMENT_SELECT}`,
    params
  );

  return result.rows[0] || null;
}

/**
 * Save document pages/sheets
 */
export async function saveDocumentPages(
  documentId: string,
  pages: SavePageData[]
): Promise<DocumentPageOrSheet[]> {
  return transaction(async (client) => {
    const savedPages: DocumentPageOrSheet[] = [];

    for (const page of pages) {
      const id = randomUUID();
      const now = new Date();

      const result = await client.query<DocumentPageOrSheet>(
        `INSERT INTO document_pages_or_sheets (id, document_id, page_number, sheet_name, page_type, raw_text, parsed_rows, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (document_id, page_number, sheet_name) DO UPDATE SET
           page_type = EXCLUDED.page_type,
           raw_text = EXCLUDED.raw_text,
           parsed_rows = EXCLUDED.parsed_rows,
           updated_at = NOW()
         RETURNING id, document_id, page_number AS index, page_type AS type, sheet_name AS name, raw_text, parsed_rows, created_at`,
        [
          id,
          documentId,
          page.index,
          page.name,
          page.type,
          page.raw_text,
          page.parsed_rows ? JSON.stringify(page.parsed_rows) : null,
          now,
        ]
      );

      savedPages.push(result.rows[0]);
    }

    return savedPages;
  });
}

/**
 * Get document by ID
 */
export async function getDocument(documentId: string): Promise<Document | null> {
  const result = await query<Document>(
    `SELECT ${DOCUMENT_SELECT} FROM documents WHERE id = $1`,
    [documentId]
  );

  return result.rows[0] || null;
}

/**
 * Get document pages/sheets
 */
export async function getDocumentPages(documentId: string): Promise<DocumentPageOrSheet[]> {
  const result = await query<DocumentPageOrSheet>(
    `SELECT id, document_id, page_number AS index, page_type AS type, sheet_name AS name, raw_text, parsed_rows, created_at
     FROM document_pages_or_sheets WHERE document_id = $1 ORDER BY page_number, sheet_name`,
    [documentId]
  );

  return result.rows;
}

/**
 * Get documents with filters and pagination
 */
export async function getDocuments(
  filters: GetDocumentsFilters = {},
  page = 1,
  limit = 20
): Promise<PaginatedResult<Document>> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (filters.status) {
    conditions.push(`status = $${paramIndex++}`);
    params.push(filters.status);
  }
  if (filters.mime_type) {
    conditions.push(`mime_type = $${paramIndex++}`);
    params.push(filters.mime_type);
  }
  if (filters.date_from) {
    conditions.push(`created_at >= $${paramIndex++}`);
    params.push(filters.date_from);
  }
  if (filters.date_to) {
    conditions.push(`created_at <= $${paramIndex++}`);
    params.push(filters.date_to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const offset = (page - 1) * limit;

  // Get total count
  const countResult = await query<{ count: string }>(
    `SELECT COUNT(*) FROM documents ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0]?.count || "0", 10);

  // Get paginated results
  params.push(limit, offset);
  const result = await query<Document>(
    `SELECT ${DOCUMENT_SELECT} FROM documents ${whereClause} ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
    params
  );

  return {
    data: result.rows,
    total,
    page,
    page_size: limit,
    total_pages: Math.ceil(total / limit),
  };
}

/**
 * Save processing job tracking record
 */
export async function saveProcessingJob(
  documentId: string,
  jobId: string,
  queueName: string
): Promise<ProcessingJobData & { id: string; created_at: Date; updated_at: Date }> {
  const id = randomUUID();
  const now = new Date();

  const result = await query(
    `INSERT INTO processing_jobs (id, job_id, queue_name, document_id, job_type, status, progress, payload, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'process-document', 'waiting', 0, $5, $6, $6)
     RETURNING *`,
    [id, jobId, queueName, documentId, JSON.stringify({ documentId }), now]
  );

  return result.rows[0] as any;
}

/**
 * Update processing job status
 */
export async function updateProcessingJob(
  jobId: string,
  status: "waiting" | "active" | "completed" | "failed" | "delayed",
  errorMessage?: string,
  result?: unknown
): Promise<any> {
  const fields: string[] = ["status = $2", "updated_at = NOW()"];
  const params: unknown[] = [jobId, status];
  let paramIndex = 3;

  if (status === "active") {
    fields.push(`started_at = $${paramIndex++}`);
    params.push(new Date());
  }
  if (status === "completed" || status === "failed") {
    fields.push(`completed_at = $${paramIndex++}`);
    params.push(new Date());
    fields.push(`progress = $${paramIndex++}`);
    params.push(100);
  }
  if (errorMessage !== undefined) {
    fields.push(`error_message = $${paramIndex++}`);
    params.push(errorMessage);
  }
  if (result !== undefined) {
    fields.push(`result = $${paramIndex++}`);
    params.push(JSON.stringify(result));
  }

  const result_query = await query(
    `UPDATE processing_jobs SET ${fields.join(", ")} WHERE job_id = $1 RETURNING *`,
    params
  );

  return result_query.rows[0] || null;
}